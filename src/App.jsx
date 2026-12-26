import { lazy, Suspense, useState, useEffect, useRef, useMemo } from 'react';
import {
  Sun,
  Moon,
  Plus,
  X,
  ArrowDown,
  ArrowUp,
  Activity,
  AlertCircle,
  RotateCcw,
  ClipboardPaste,
  Download,
  Upload,
  Printer,
  Edit3,
  Undo2,
  Menu,
} from 'lucide-react';
import { GlassActionButton, GlassBadge, GlassSelect } from './components/liquid-glass';
const SilkWaves = lazy(() => import('./components/SilkWaves'));

// ============================================================================
// CHANDIGARH UNIVERSITY OFFICIAL GRADING SCALE & PRESETS
// ============================================================================
const CU_GRADES = [
  { grade: 'A+', performance: 'Outstanding', points: 10 },
  { grade: 'A', performance: 'Excellent', points: 9 },
  { grade: 'B+', performance: 'Very Good', points: 8 },
  { grade: 'B', performance: 'Good', points: 7 },
  { grade: 'C+', performance: 'Average', points: 6 },
  { grade: 'C', performance: 'Below Average', points: 5 },
  { grade: 'D', performance: 'Marginal', points: 4 },
  { grade: 'E', performance: 'Exposed', points: 0 },
  { grade: 'F', performance: 'Fail / Poor', points: 0 },
  { grade: 'I', performance: 'Incomplete', points: 0 },
];

const PASSING_GRADES = ['D', 'C', 'C+', 'B', 'B+', 'A', 'A+'];

const GRADE_POINT_MAP = CU_GRADES.reduce((acc, item) => {
  acc[item.grade] = item.points;
  return acc;
}, {});

const CREDIT_OPTIONS = Array.from({ length: 40 }, (_, index) => {
  const credits = (index + 1) / 2;
  return { value: String(credits), label: String(credits) };
});

const STORAGE_KEY = 'cu_grade_calc_v3';
const SITE_URL = 'https://gradedass-x8oa.onrender.com';
const MAX_IMAGE_IMPORT_SIZE = 15 * 1024 * 1024;
const MAX_CGPA_IMAGES = 10;
const ROMAN_SEMESTERS = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7,
  VIII: 8,
};

const SAMPLE_CUIMS_TEXT = `21CSH-201\tData Structures & Algorithms\t4.00\tA+
21CST-202\tDiscrete Mathematics\t4.00\tA
21CSH-203\tDatabase Management Systems\t4.00\tB+
21CST-204\tComputer Organization\t3.00\tB
21CSP-205\tCompetitive Coding Lab\t1.50\tA+`;

const DEFAULT_SUBJECTS = [
  { id: 'sub-1', name: '', grade: '', credits: '', simGrade: '' },
];

const DEFAULT_SEMESTERS = [
  { id: 'sem-1', name: 'Semester 1', sgpa: '', offeredCredits: '', earnedCredits: '', subjects: null },
];

function getSemesterKey(name) {
  const label = String(name ?? '').trim();
  const match = label.match(/\b(?:semester|sem\.?)\s*[-–:]?\s*(\d{1,2}|[ivx]+)\b/i);
  if (!match) return `label:${label.toLowerCase()}`;

  const value = match[1].toUpperCase();
  const number = /^\d+$/.test(value) ? Number(value) : ROMAN_SEMESTERS[value];
  return number ? `semester:${number}` : `label:${label.toLowerCase()}`;
}

function isSemesterEmpty(semester) {
  return !String(semester.sgpa ?? '').trim() &&
    !String(semester.offeredCredits ?? '').trim();
}

function getNextSemesterName(existing, reserved = []) {
  const reservedKeys = new Set(reserved.map((semester) => getSemesterKey(semester.name)));
  const emptySemester = existing.find(
    (semester) => isSemesterEmpty(semester) && !reservedKeys.has(getSemesterKey(semester.name))
  );
  if (emptySemester) return emptySemester.name || 'Semester 1';

  const occupiedKeys = new Set([
    ...existing.filter((semester) => !isSemesterEmpty(semester)).map((semester) => getSemesterKey(semester.name)),
    ...reservedKeys,
  ]);
  for (let number = 1; number <= 8; number += 1) {
    if (!occupiedKeys.has(`semester:${number}`)) return `Semester ${number}`;
  }
  return `Semester ${existing.length + reserved.length + 1}`;
}

function mergeSemesterResults(existing, imported) {
  const merged = existing.map((semester) => ({ ...semester }));
  imported.forEach((result) => {
    const resultKey = getSemesterKey(result.name);
    let index = merged.findIndex((semester) => getSemesterKey(semester.name) === resultKey);
    if (index === -1) index = merged.findIndex(isSemesterEmpty);

    if (index === -1) {
      merged.push(result);
      return;
    }

    merged[index] = {
      ...merged[index],
      ...result,
      id: merged[index].id,
      name: result.name || merged[index].name,
    };
  });
  return merged;
}

function assignMissingSemesterName(results, rawText, existing, reserved = []) {
  const hasSemesterHeading = /\b(?:semester|sem\.?)\s*[-–:]?\s*(?:\d{1,2}|[ivx]+)\b/i.test(
    rawText
  );
  if (results.length !== 1 || hasSemesterHeading) return results;

  const name = getNextSemesterName(existing, reserved);
  return results.map((result) => ({ ...result, name }));
}

function getPageFromPath() {
  const path = window.location.pathname.replace(/\/+$/, '');
  if (path === '/cgpa') return 'cgpa';
  if (path === '/guide') return 'guide';
  return 'sgpa';
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================
function sanitizeDecimalInput(val) {
  if (val === '') return '';
  if (/^\d*\.?\d*$/.test(val)) return val;
  return null;
}

function formatNum(num, maxDecimals = 2) {
  if (num === null || num === undefined || isNaN(num)) return '0';
  const factor = Math.pow(10, maxDecimals);
  const rounded = Math.round(num * factor) / factor;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function getCuStanding(score) {
  if (score === null || isNaN(score)) return '--';
  if (score >= 9.5) return 'Outstanding (A+)';
  if (score >= 8.5) return 'Excellent (A)';
  if (score >= 7.5) return 'Very Good (B+)';
  if (score >= 6.5) return 'Good (B)';
  if (score >= 5.5) return 'Average (C+)';
  if (score >= 4.5) return 'Below Average (C)';
  if (score >= 4.0) return 'Marginal (D)';
  return 'Below Minimum';
}

// Smart CUIMS Result Table Parser
function parseCuimsText(rawText) {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const validGrades = new Set(CU_GRADES.map((g) => g.grade));
  const parsed = [];

  for (const line of lines) {
    // Skip obvious header rows
    if (/^(course|subject|code|sr\.?|s\.?\s*no)/i.test(line) && /grade|credit/i.test(line)) {
      continue;
    }
    if (/^(?:semester|sem\.?)\s*[-–:]?\s*(?:\d{1,2}|[ivx]+)\b/i.test(line)) {
      continue;
    }

    const tokenCandidates = [
      line.split(/\t+|\s{2,}/).map((token) => token.trim()).filter(Boolean),
      line.split(/\s+/).filter(Boolean),
      ...(line.includes(',') ? [line.split(/,\s*/).map((token) => token.trim()).filter(Boolean)] : []),
    ];
    let tokens = [];
    let gradeIdx = -1;
    let creditIdx = -1;

    for (const candidate of tokenCandidates) {
      if (candidate.length < 2) continue;

      let candidateGradeIdx = -1;
      for (let index = candidate.length - 1; index >= 0; index -= 1) {
        const upper = candidate[index].toUpperCase().replace(/[^A-Z+]/g, '');
        if (validGrades.has(upper) && candidate[index].length <= 3) {
          candidateGradeIdx = index;
          break;
        }
      }
      if (candidateGradeIdx === -1) continue;

      let candidateCreditIdx = -1;
      for (let index = candidate.length - 1; index >= 0; index -= 1) {
        if (index === candidateGradeIdx || !/^\d+(\.\d+)?$/.test(candidate[index])) continue;
        const value = Number(candidate[index]);
        if (value >= 0.5 && value <= 20) {
          candidateCreditIdx = index;
          break;
        }
      }

      if (candidateCreditIdx >= 0 || gradeIdx === -1) {
        tokens = candidate;
        gradeIdx = candidateGradeIdx;
        creditIdx = candidateCreditIdx;
      }
      if (candidateCreditIdx >= 0) break;
    }

    if (gradeIdx === -1) continue;
    const foundGrade = tokens[gradeIdx].toUpperCase().replace(/[^A-Z+]/g, '');
    const foundCredit = creditIdx >= 0 ? tokens[creditIdx] : '';
    // 3. Reconstruct subject name from remaining tokens
    const nameTokens = tokens.filter(
      (token, idx) =>
        idx !== gradeIdx &&
        idx !== creditIdx &&
        !/^\d+(?:\.\d+)?$/.test(token) &&
        !/^(?:p|pass)$/i.test(token)
    );
    // Drop leading serial number if present (e.g. "1" or "1.")
    if (nameTokens.length > 1 && /^\d+\.?$/.test(nameTokens[0])) {
      nameTokens.shift();
    }
    const name = nameTokens.join(' ').trim() || `Subject ${parsed.length + 1}`;

    parsed.push({
      id: `imp-${Date.now()}-${parsed.length}`,
      name,
      credits: foundCredit,
      grade: foundGrade,
      simGrade: '',
    });
  }

  return parsed;
}

function parseCuimsSemesterResults(rawText) {
  const groups = [];
  let currentGroup = null;
  const getOrCreateGroup = (name) => {
    const group = {
      name,
      sgpa: null,
      offeredCredits: null,
      subjects: [],
    };
    groups.push(group);
    return group;
  };
  const semesterHeading = /\b(?:semester|sem\.?)\s*[-–:]?\s*(\d{1,2}|[ivx]+)\b/i;

  rawText.split(/\r?\n/).forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) return;

    const headingMatch = line.match(semesterHeading);
    if (headingMatch) {
      const semesterName = `Semester ${headingMatch[1].toUpperCase()}`;
      if (!currentGroup || currentGroup.name !== semesterName) {
        currentGroup = getOrCreateGroup(semesterName);
      }
    }

    if (!currentGroup) currentGroup = getOrCreateGroup('Semester 1');

    const sgpaMatch = line.match(/\bS\.?\s*G\.?\s*P\.?\s*A\b\s*[:=–-]?\s*(\d{1,2}(?:\.\d+)?)/i);
    if (sgpaMatch) {
      const value = Number(sgpaMatch[1]);
      if (value >= 0 && value <= 10) currentGroup.sgpa = value;
    }

    const creditsMatch = line.match(/\b(?:total\s+|offered\s+)?credits?\b\s*[:=–-]?\s*(\d+(?:\.\d+)?)/i);
    if (creditsMatch) {
      const value = Number(creditsMatch[1]);
      if (value > 0) currentGroup.offeredCredits = value;
    }

    if (
      headingMatch ||
      /\b(?:S\.?\s*G\.?\s*P\.?\s*A|credits?)\b/i.test(line)
    ) {
      return;
    }

    const subjects = parseCuimsText(line);
    currentGroup.subjects.push(
      ...subjects.map((subject, index) => ({
        ...subject,
        id: `imp-${Date.now()}-${currentGroup.subjects.length + index}`,
      }))
    );
  });

  return groups.flatMap((group, index) => {
    const subjectCredits = group.subjects.reduce(
      (sum, subject) => sum + Number(subject.credits || 0),
      0
    );
    const offeredCredits = group.offeredCredits ?? subjectCredits;
    const weightedPoints = group.subjects.reduce(
      (sum, subject) =>
        sum + Number(subject.credits) * (GRADE_POINT_MAP[subject.grade] ?? 0),
      0
    );
    const sgpa =
      group.sgpa ??
      (subjectCredits > 0 && group.subjects.length > 0
        ? weightedPoints / subjectCredits
        : null);

    if (sgpa === null) return [];

    const earnedCredits = group.subjects.reduce(
      (sum, subject) =>
        sum +
        (PASSING_GRADES.includes(subject.grade) ? Number(subject.credits) : 0),
      0
    );

    return [
      {
        id: `import-sem-${Date.now()}-${index}`,
        name: group.name,
        sgpa: sgpa.toFixed(2),
        offeredCredits: offeredCredits ? formatNum(offeredCredits) : '',
        earnedCredits: group.subjects.length
          ? subjectCredits > 0
            ? formatNum(earnedCredits)
            : ''
          : offeredCredits
            ? formatNum(offeredCredits)
            : '',
        subjects: group.subjects.length ? group.subjects : null,
      },
    ];
  });
}

function countCuimsCourseCodes(text) {
  const matches =
    text.match(
      /\b(?:[A-Z0-9]{2,}(?:-[A-Z0-9]{2,})+(?:\.\d+)?|\d{2}[A-Z]{2,}\d{2,})\b/gi
    ) ?? [];
  return new Set(matches.map((match) => match.toUpperCase())).size;
}

function hasCuimsSgpa(text) {
  return /\bS\.?\s*G\.?\s*P\.?\s*A\b\s*[:=–-]?\s*\d{1,2}(?:\.\d+)?/i.test(text);
}

function scoreCuimsOcrText(text, confidence) {
  const subjectCount = parseCuimsText(text).length;
  const courseCodeCount = countCuimsCourseCodes(text);
  const hasSemesterHeading = /\b(?:semester|sem\.?)\s*[-–:]?\s*(?:\d{1,2}|[ivx]+)\b/i.test(
    text
  );
  return (
    (hasSemesterHeading ? 10000 : 0) +
    (hasCuimsSgpa(text) ? 10000 : 0) +
    subjectCount * 100 -
    Math.max(0, courseCodeCount - subjectCount) * 250 +
    confidence / 100
  );
}

async function prepareCuimsImageForOcr(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(2, 2800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Could not prepare the image for recognition.');

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = frame.data;
    const pixelCount = canvas.width * canvas.height;
    const bluePixels = new Uint8Array(pixelCount);
    const horizontalBlueArea = new Uint8Array(pixelCount);
    const selectedArea = new Uint8Array(pixelCount);

    for (let index = 0; index < pixelCount; index += 1) {
      const offset = index * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      if (blue > 105 && blue > red * 1.2 && blue > green * 1.12) {
        bluePixels[index] = 1;
        const x = index % canvas.width;
        const y = Math.floor(index / canvas.width);
        for (let dx = -4; dx <= 4; dx += 1) {
          const expandedX = x + dx;
          if (expandedX >= 0 && expandedX < canvas.width) {
            horizontalBlueArea[y * canvas.width + expandedX] = 1;
          }
        }
      }
    }

    for (let index = 0; index < pixelCount; index += 1) {
      if (!horizontalBlueArea[index]) continue;
      const x = index % canvas.width;
      const y = Math.floor(index / canvas.width);
      for (let dy = -3; dy <= 3; dy += 1) {
        const expandedY = y + dy;
        if (expandedY >= 0 && expandedY < canvas.height) {
          selectedArea[expandedY * canvas.width + x] = 1;
        }
      }
    }

    for (let index = 0; index < pixelCount; index += 1) {
      const offset = index * 4;
      const gray =
        pixels[offset] * 0.299 +
        pixels[offset + 1] * 0.587 +
        pixels[offset + 2] * 0.114;
      const value = bluePixels[index]
        ? 255
        : selectedArea[index] && gray > 150
          ? 0
          : gray < 190
            ? 0
            : 255;
      pixels[offset] = value;
      pixels[offset + 1] = value;
      pixels[offset + 2] = value;
      pixels[offset + 3] = 255;
    }

    context.putImageData(frame, 0, 0);
    return canvas;
  } finally {
    bitmap.close();
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isValidDecimalValue(value) {
  return (
    value === '' ||
    (typeof value === 'number' && Number.isFinite(value)) ||
    (typeof value === 'string' && sanitizeDecimalInput(value) !== null)
  );
}

function isValidSubjectRecord(subject) {
  return (
    isPlainObject(subject) &&
    typeof subject.name === 'string' &&
    (subject.grade === '' || CU_GRADES.some((grade) => grade.grade === subject.grade)) &&
    isValidDecimalValue(subject.credits) &&
    (subject.simGrade === undefined ||
      subject.simGrade === '' ||
      PASSING_GRADES.includes(subject.simGrade)) &&
    (subject.id === undefined || typeof subject.id === 'string')
  );
}

function isValidSavedData(data) {
  const isValidIdSet = (records) => {
    const ids = records.map((record) => record.id).filter(Boolean);
    return ids.length === new Set(ids).size;
  };
  const isValidSemester = (semester) =>
    isPlainObject(semester) &&
    typeof semester.name === 'string' &&
    isValidDecimalValue(semester.sgpa) &&
    isValidDecimalValue(semester.offeredCredits) &&
    isValidDecimalValue(semester.earnedCredits) &&
    (semester.id === undefined || typeof semester.id === 'string') &&
    (semester.subjects == null ||
      (Array.isArray(semester.subjects) &&
        semester.subjects.every(isValidSubjectRecord) &&
        isValidIdSet(semester.subjects)));

  if (
    !isPlainObject(data) ||
    !Array.isArray(data.subjects) ||
    data.subjects.length === 0 ||
    !data.subjects.every(isValidSubjectRecord) ||
    !isValidIdSet(data.subjects) ||
    !Array.isArray(data.semesters) ||
    data.semesters.length === 0 ||
    !data.semesters.every(isValidSemester) ||
    !isValidIdSet(data.semesters)
  ) {
    return false;
  }

  if (
    (data.isDark !== undefined && typeof data.isDark !== 'boolean') ||
    // Keep pre-Day/Night saves valid; their isDark value selects the migrated theme.
    (data.themePreference !== undefined &&
      !['light', 'dark', 'system'].includes(data.themePreference)) ||
    (data.cgpaMethod !== undefined &&
      !['credit', 'quick', 'average'].includes(data.cgpaMethod))
  ) {
    return false;
  }

  if (
    data.quickUpdate !== undefined &&
    (!isPlainObject(data.quickUpdate) ||
      !['prevCgpa', 'prevCredits', 'newSgpa', 'newCredits'].every((field) =>
        isValidDecimalValue(data.quickUpdate[field])
      ))
  ) {
    return false;
  }

  return (
    data.studentMeta === undefined ||
    (isPlainObject(data.studentMeta) &&
      typeof data.studentMeta.name === 'string' &&
      typeof data.studentMeta.uid === 'string')
  );
}

function withUniqueRecordIds(records, prefix) {
  const ids = new Set();
  return records.map((record, index) => {
    const existingId = record.id?.trim();
    const id =
      existingId && !ids.has(existingId)
        ? existingId
        : `${prefix}-${Date.now()}-${index}`;
    ids.add(id);
    return { ...record, id };
  });
}

function normalizeRecordIds(data, prefix) {
  const semesters = withUniqueRecordIds(data.semesters, `${prefix}-semester`).map(
    (semester) => ({
      ...semester,
      subjects: Array.isArray(semester.subjects)
        ? withUniqueRecordIds(
            semester.subjects,
            `${prefix}-${semester.id}-subject`
          )
        : semester.subjects,
    })
  );
  return {
    ...data,
    subjects: withUniqueRecordIds(data.subjects, `${prefix}-subject`),
    semesters,
  };
}

// ============================================================================
// CREDIT SELECTOR
// ============================================================================
function CreditSelect({
  value,
  onChange,
  placeholder = 'Select',
  ariaLabel = 'Choose credits',
  id,
  ariaDescribedBy,
  ariaInvalid = false,
  hasError = false,
}) {
  const parsedValue = Number.parseFloat(value);
  const selectedValue = Number.isFinite(parsedValue) ? String(parsedValue) : '';
  const options = CREDIT_OPTIONS.some((option) => option.value === selectedValue)
    ? CREDIT_OPTIONS
    : selectedValue
      ? [{ value: selectedValue, label: formatNum(parsedValue) }, ...CREDIT_OPTIONS]
      : CREDIT_OPTIONS;

  return (
    <GlassSelect
      ariaLabel={ariaLabel}
      placeholder={placeholder}
      id={id}
      value={selectedValue}
      onValueChange={onChange}
      options={options}
      ariaDescribedBy={ariaDescribedBy}
      ariaInvalid={ariaInvalid}
      className={`credit-select ${hasError ? 'has-error' : ''}`}
    />
  );
}

// ============================================================================
// MINIMALIST CIRCULAR PROGRESS RING
// ============================================================================
function ResultRing({ value, label = 'OUT OF 10' }) {
  const radius = 60;
  const stroke = 6.5;
  const normalizedRadius = radius - stroke / 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  const hasVal = value !== null && !isNaN(value);
  const clamped = hasVal ? Math.min(Math.max(value, 0), 10) : 0;
  const strokeDashoffset = circumference - (clamped / 10) * circumference;

  return (
    <div className="relative flex items-center justify-center my-4">
      <svg height={radius * 2} width={radius * 2} className="-rotate-90">
        <circle
          className="result-ring-track"
          fill="transparent"
          strokeWidth={stroke}
          r={normalizedRadius}
          cx={radius}
          cy={radius}
        />
        <circle
          className="result-ring-value"
          fill="transparent"
          strokeWidth={stroke}
          strokeDasharray={`${circumference} ${circumference}`}
          style={{
            strokeDashoffset: hasVal ? strokeDashoffset : circumference,
          }}
          strokeLinecap="round"
          r={normalizedRadius}
          cx={radius}
          cy={radius}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-3xl font-bold font-mono tracking-tight tabular-nums">
          {hasVal ? value.toFixed(2) : '--'}
        </span>
        <span className="result-ring-label text-[10px] font-medium tracking-wide mt-1">
          {label}
        </span>
      </div>
    </div>
  );
}

// ============================================================================
// MAIN APPLICATION
// ============================================================================
export default function App() {
  const loadSaved = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { data: null, invalid: false };
      const data = JSON.parse(raw);
      return isValidSavedData(data)
        ? { data: normalizeRecordIds(data, 'saved'), invalid: false }
        : { data: null, invalid: true };
    } catch {
      return { data: null, invalid: true };
    }
  };

  const [savedLoad] = useState(loadSaved);
  const saved = savedLoad.data;
  const [currentPage, setCurrentPage] = useState(getPageFromPath);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Core Theme & Data State
  const [themePreference, setThemePreference] = useState(() => {
    try {
      const savedPreference = localStorage.getItem('gradedass-theme-preference');
      if (savedPreference === 'light' || savedPreference === 'dark') return savedPreference;
      if (savedPreference === 'system') {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
    } catch {
      // The app can still use the OS preference when browser storage is unavailable.
    }
    return saved?.isDark === true ? 'dark' : 'light';
  });
  const isDark = themePreference === 'dark';
  const [subjects, setSubjectsState] = useState(
    Array.isArray(saved?.subjects) && saved.subjects.length > 0
      ? saved.subjects
      : DEFAULT_SUBJECTS
  );
  const [editingSemesterId, setEditingSemesterId] = useState(null);

  // CGPA State
  const [cgpaMethod, setCgpaMethod] = useState(saved?.cgpaMethod ?? 'credit'); // 'credit' | 'quick' | 'average'
  const [semesters, setSemesters] = useState(
    Array.isArray(saved?.semesters) && saved.semesters.length > 0
      ? saved.semesters
      : DEFAULT_SEMESTERS
  );
  const [cgpaImages, setCgpaImages] = useState([]);
  const [isReadingCgpaImages, setIsReadingCgpaImages] = useState(false);
  const [cgpaImageStatus, setCgpaImageStatus] = useState('');
  const [quickUpdate, setQuickUpdate] = useState(
    saved?.quickUpdate ?? {
      prevCgpa: '',
      prevCredits: '',
      newSgpa: '',
      newCredits: '',
    }
  );

  // Modals & UI State
  const [showCuimsModal, setShowCuimsModal] = useState(false);
  const [cuimsRawText, setCuimsRawText] = useState('');
  const [cuimsImportTarget, setCuimsImportTarget] = useState('sgpa');
  const [isOcrPreview, setIsOcrPreview] = useState(false);
  const [isOcrReviewed, setIsOcrReviewed] = useState(false);
  const [isReadingImage, setIsReadingImage] = useState(false);
  const [imageOcrStatus, setImageOcrStatus] = useState('');
  const [isImageDragOver, setIsImageDragOver] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [showClearCgpaModal, setShowClearCgpaModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [pdfReportType, setPdfReportType] = useState('sgpa');
  const [pdfDetailsError, setPdfDetailsError] = useState('');
  const [pdfGateError, setPdfGateError] = useState('');
  const [printDate, setPrintDate] = useState('');
  const [studentMeta, setStudentMeta] = useState(
    saved?.studentMeta ?? { name: '', uid: '' }
  );

  // Toast + Undo State
  const [toast, setToast] = useState(
    savedLoad.invalid
      ? {
          message: 'Saved data could not be read. Reset the calculator to save a fresh copy.',
          undoAction: null,
        }
      : null
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [isAddingToCgpa, setIsAddingToCgpa] = useState(false);
  const [showSgpaValidation, setShowSgpaValidation] = useState(false);
  const [recommendations, setRecommendations] = useState(null);
  const [generatedCgpaSignature, setGeneratedCgpaSignature] = useState('');
  const sgpaGenerationRef = useRef(0);
  const sgpaGenerationTimeoutRef = useRef(null);
  const cgpaAddTimeoutRef = useRef(null);
  const toastTimerRef = useRef(null);
  const imageFileInputRef = useRef(null);
  const cgpaFileInputRef = useRef(null);
  const imageOcrInProgressRef = useRef(false);
  const cgpaOcrInProgressRef = useRef(false);
  const cgpaImagesRef = useRef(cgpaImages);
  const subjectInputRefs = useRef({});
  const focusNextSubjectIdRef = useRef(null);
  const storageWriteErrorShownRef = useRef(false);
  const preserveInvalidSavedDataRef = useRef(savedLoad.invalid);
  const [initialPersistedSnapshot] = useState(() =>
    JSON.stringify({
      isDark,
      themePreference,
      subjects,
      cgpaMethod,
      semesters,
      quickUpdate,
      studentMeta,
    })
  );

  const cancelPendingCgpaAdd = () => {
    if (cgpaAddTimeoutRef.current) {
      window.clearTimeout(cgpaAddTimeoutRef.current);
      cgpaAddTimeoutRef.current = null;
      setIsAddingToCgpa(false);
    }
  };

  const setSubjects = (nextSubjects) => {
    cancelPendingCgpaAdd();
    sgpaGenerationRef.current += 1;
    if (sgpaGenerationTimeoutRef.current) {
      window.clearTimeout(sgpaGenerationTimeoutRef.current.timer);
      sgpaGenerationTimeoutRef.current.resolve();
      sgpaGenerationTimeoutRef.current = null;
    }
    setIsGenerating(false);
    setRecommendations(null);
    setShowSgpaValidation(false);
    setSubjectsState(nextSubjects);
  };

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = isDark ? 'dark' : 'light';
    root.dataset.accentColor = 'red';
    root.dataset.grayColor = isDark ? 'slate' : 'gray';
  }, [isDark]);

  useEffect(() => {
    const canonicalPath = `/${getPageFromPath()}`;
    if (window.location.pathname !== canonicalPath) {
      window.history.replaceState(null, '', canonicalPath);
    }
    const handlePopState = () => {
      setMobileMenuOpen(false);
      setCurrentPage(getPageFromPath());
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const seo = {
      sgpa: {
        title: 'Chandigarh University SGPA Calculator | GradeDass',
        description: 'Calculate your Chandigarh University SGPA online using subject credits and the official CU 10-point grade scale. Add subjects, review grade points, and get instant semester results.',
        keywords: 'Chandigarh University SGPA calculator, CU SGPA calculator, SGPA calculator Chandigarh University, 10 point SGPA calculator, CU grade point calculator, semester grade point average',
        name: 'Chandigarh University SGPA Calculator',
      },
      cgpa: {
        title: 'Chandigarh University CGPA Calculator | GradeDass',
        description: 'Calculate your Chandigarh University CGPA across semesters using SGPA and credit values. Supports credit-based, quick-update, average, and CUIMS semester methods.',
        keywords: 'Chandigarh University CGPA calculator, CU CGPA calculator, CGPA calculator Chandigarh University, semester CGPA calculator, 10 point CGPA calculator, CUIMS CGPA',
        name: 'Chandigarh University CGPA Calculator',
      },
      guide: {
        title: 'Chandigarh University Grading & Evaluation Guide | GradeDass',
        description: 'Explore the Chandigarh University grading scale, grade points, SGPA and CGPA formulas, assessment splits, relative grading rules, and worked examples.',
        keywords: 'Chandigarh University grading system, CU grade scale, CU grade points, SGPA formula, CGPA formula, relative grading Chandigarh University, CU evaluation guide',
        name: 'Chandigarh University Grading and Evaluation Guide',
      },
    }[currentPage];

    document.title = seo.title;

    const setMeta = (attribute, key, content) => {
      let element = document.head.querySelector(`meta[${attribute}="${key}"]`);
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attribute, key);
        document.head.appendChild(element);
      }
      element.setAttribute('content', content);
    };

    setMeta('name', 'description', seo.description);
    setMeta('name', 'keywords', seo.keywords);
    setMeta('property', 'og:title', seo.title);
    setMeta('property', 'og:description', seo.description);
    setMeta('property', 'og:type', 'website');
    setMeta('property', 'og:site_name', 'GradeDass');
    setMeta('property', 'og:locale', 'en_IN');
    setMeta('property', 'og:image', `${SITE_URL}/gradedass-social.svg`);
    setMeta('property', 'og:image:secure_url', `${SITE_URL}/gradedass-social.svg`);
    setMeta('property', 'og:image:type', 'image/svg+xml');
    setMeta('property', 'og:image:width', '1200');
    setMeta('property', 'og:image:height', '630');
    setMeta('name', 'twitter:title', seo.title);
    setMeta('name', 'twitter:description', seo.description);
    setMeta('name', 'twitter:card', 'summary_large_image');
    setMeta('name', 'twitter:image', `${SITE_URL}/gradedass-social.svg`);
    setMeta('name', 'twitter:site', '@GradeDass');
    setMeta('name', 'twitter:creator', '@GradeDass');

    const canonicalUrl =
      currentPage === 'sgpa'
        ? `${SITE_URL}/sgpa`
        : currentPage === 'cgpa'
          ? `${SITE_URL}/cgpa`
          : `${SITE_URL}/guide`;
    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', canonicalUrl);
    setMeta('property', 'og:url', canonicalUrl);

    let ldJson = document.getElementById('gradedass-structured-data');
    if (!ldJson) {
      ldJson = document.createElement('script');
      ldJson.id = 'gradedass-structured-data';
      ldJson.type = 'application/ld+json';
      document.head.appendChild(ldJson);
    }

    const appSchema = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: seo.name,
      url: canonicalUrl,
      image: `${SITE_URL}/gradedass-social.svg`,
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript',
      description: seo.description,
      isAccessibleForFree: true,
      inLanguage: 'en-IN',
      publisher: {
        '@type': 'Organization',
        name: 'GradeDass',
        url: SITE_URL,
        logo: {
          '@type': 'ImageObject',
          url: `${SITE_URL}/gradedass.svg`,
        },
      },
      isPartOf: {
        '@type': 'WebSite',
        name: 'GradeDass',
        url: SITE_URL,
      },
      about: {
        '@type': 'EducationalOrganization',
        name: 'Chandigarh University',
        address: {
          '@type': 'PostalAddress',
          addressLocality: 'Mohali',
          addressRegion: 'Punjab',
          addressCountry: 'IN',
        },
      },
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'INR',
      },
    };

    const faqSchema = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: currentPage === 'cgpa'
            ? 'How do you calculate CGPA at Chandigarh University?'
            : currentPage === 'guide'
              ? 'What is the difference between SGPA and CGPA?'
              : 'How do you calculate SGPA at Chandigarh University?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: currentPage === 'cgpa'
              ? 'CGPA is calculated by dividing the total credit-weighted semester scores by the total credits earned across completed semesters.'
              : currentPage === 'guide'
                ? 'SGPA measures one semester using that semester subject credits and grade points. CGPA measures cumulative performance across all completed semesters using all accumulated credits.'
                : 'SGPA is calculated by dividing the sum of subject credits multiplied by their grade points by the total credits in the semester.',
          },
        },
        {
          '@type': 'Question',
          name: 'What grading scale does Chandigarh University use?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Chandigarh University uses a 10-point Choice Based Credit System in which A+ represents 10 grade points and lower letter grades represent proportionally lower points.',
          },
        },
      ],
    };

    const websiteSchema = {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'GradeDass',
      alternateName: [
        'GradeDass Chandigarh University Calculator',
        'GradeDass SGPA Calculator',
        'GradeDass CGPA Calculator',
      ],
      url: SITE_URL,
      inLanguage: 'en-IN',
      publisher: {
        '@type': 'Organization',
        name: 'GradeDass',
        url: SITE_URL,
      },
    };

    const breadcrumbSchema = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'GradeDass',
          item: `${SITE_URL}/`,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: seo.name,
          item: canonicalUrl,
        },
      ],
    };

    ldJson.textContent = JSON.stringify([
      websiteSchema,
      appSchema,
      breadcrumbSchema,
      faqSchema,
    ]);
  }, [currentPage]);

  const navigateTo = (page) => {
    setMobileMenuOpen(false);
    if (page !== currentPage) {
      window.history.pushState(null, '', `/${page}`);
      setCurrentPage(page);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showToast = (message, undoAction = null) => {
    const humanMessage =
      typeof message === 'string'
        ? (/^(?:\[|\{)/.test(message.trim()) ? 'The operation could not be completed. Please try again.' : message)
        : 'The operation could not be completed. Please try again.';
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message: humanMessage, undoAction });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, undoAction ? 6000 : 3000);
  };

  const changeThemePreference = (preference) => {
    setThemePreference(preference);
    try {
      localStorage.setItem('gradedass-theme-preference', preference);
    } catch {
      showToast('Could not save your theme preference in this browser.');
    }
  };

  // Persist ALL state to localStorage
  useEffect(() => {
    const data = {
      isDark,
      themePreference,
      subjects,
      cgpaMethod,
      semesters,
      quickUpdate,
      studentMeta,
    };
    if (preserveInvalidSavedDataRef.current) {
      if (JSON.stringify(data) === initialPersistedSnapshot) return;
      preserveInvalidSavedDataRef.current = false;
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      storageWriteErrorShownRef.current = false;
    } catch {
      if (!storageWriteErrorShownRef.current) {
        showToast('Could not save your data in this browser. Download a backup before leaving.');
        storageWriteErrorShownRef.current = true;
      }
    }
  }, [
    isDark,
    themePreference,
    subjects,
    cgpaMethod,
    semesters,
    quickUpdate,
    studentMeta,
    initialPersistedSnapshot,
  ]);

  useEffect(
    () => () => {
      cgpaImagesRef.current.forEach((image) => URL.revokeObjectURL(image.previewUrl));
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (cgpaAddTimeoutRef.current) window.clearTimeout(cgpaAddTimeoutRef.current);
      if (sgpaGenerationTimeoutRef.current) {
        window.clearTimeout(sgpaGenerationTimeoutRef.current.timer);
        sgpaGenerationTimeoutRef.current.resolve();
      }
    },
    []
  );

  useEffect(() => {
    cgpaImagesRef.current = cgpaImages;
  }, [cgpaImages]);

  // Focus newly added subject row on Enter key
  useEffect(() => {
    if (focusNextSubjectIdRef.current) {
      const el = subjectInputRefs.current[focusNextSubjectIdRef.current];
      if (el) el.focus();
      focusNextSubjectIdRef.current = null;
    }
  }, [subjects]);

  const openPrintModal = (reportType) => {
    setPdfReportType(reportType);
    setPdfDetailsError('');
    setPrintDate(new Date().toLocaleDateString());
    setShowPrintModal(true);
  };

  // ============================================================================
  // LIVE SGPA CALCULATIONS (ACTUAL + REAPPEAR SIMULATED)
  // ============================================================================
  const sgpaStats = useMemo(() => {
    let offeredCredits = 0;
    let earnedCredits = 0;
    let actualPoints = 0;
    let simPoints = 0;
    let hasSimulation = false;
    let hasMissingGrade = false;
    const specialGrades = new Set();

    subjects.forEach((sub) => {
      const c = parseFloat(sub.credits);
      const pts = GRADE_POINT_MAP[sub.grade] ?? 0;
      const isSpecial = ['E', 'F', 'I'].includes(sub.grade);
      if (isSpecial) specialGrades.add(sub.grade);

      const effectiveSimGrade = isSpecial && sub.simGrade ? sub.simGrade : sub.grade;
      const effectiveSimPts = GRADE_POINT_MAP[effectiveSimGrade] ?? 0;
      if (isSpecial && sub.simGrade) hasSimulation = true;

      if (!isNaN(c) && c > 0) {
        offeredCredits += c;
        if (!sub.grade) {
          hasMissingGrade = true;
          return;
        }
        actualPoints += c * pts;
        simPoints += c * effectiveSimPts;
        if (pts >= 4) earnedCredits += c;
      }
    });

    const actualSgpa = offeredCredits > 0 && !hasMissingGrade ? actualPoints / offeredCredits : null;
    const simSgpa = offeredCredits > 0 && !hasMissingGrade ? simPoints / offeredCredits : null;

    return {
      actualSgpa,
      simSgpa,
      hasSimulation,
      delta: actualSgpa !== null && simSgpa !== null ? simSgpa - actualSgpa : 0,
      offeredCredits,
      earnedCredits,
      totalPoints: actualPoints,
      specialGrades: Array.from(specialGrades),
    };
  }, [subjects]);

  const sgpaValidation = useMemo(() => {
    const startedRows = subjects
      .map((subject, index) => ({
        subject,
        index,
        started: Boolean(
          String(subject.name ?? '').trim() ||
          String(subject.credits ?? '').trim() ||
          String(subject.grade ?? '').trim()
        ),
      }))
      .filter((row) => row.started);
    const rowsToValidate = startedRows.length
      ? startedRows
      : subjects.slice(0, 1).map((subject, index) => ({ subject, index }));
    const errorsById = {};
    const issues = [];

    rowsToValidate.forEach(({ subject, index }) => {
      const credits = String(subject.credits ?? '').trim();
      const creditsValue = Number(credits);
      const grade = String(subject.grade ?? '').trim();
      const errors = {};

      if (!credits) {
        errors.credits = 'Select credits for this subject.';
      } else if (!Number.isFinite(creditsValue) || creditsValue <= 0) {
        errors.credits = 'Choose a credit value greater than 0.';
      }

      if (!grade) {
        errors.grade = 'Select a grade for this subject.';
      } else if (!CU_GRADES.some((item) => item.grade === grade)) {
        errors.grade = 'Choose a valid grade.';
      }

      if (Object.keys(errors).length > 0) {
        errorsById[subject.id] = errors;
        issues.push({
          subjectNumber: index + 1,
          messages: Object.values(errors),
        });
      }
    });

    return {
      errorsById,
      issues,
      isValid: startedRows.length > 0 && issues.length === 0,
    };
  }, [subjects]);

  const validateSgpaForAction = () => {
    if (
      !sgpaValidation.isValid ||
      sgpaStats.actualSgpa === null ||
      sgpaStats.offeredCredits <= 0
    ) {
      setShowSgpaValidation(true);
      return false;
    }

    setShowSgpaValidation(false);
    return true;
  };

  // ============================================================================
  // SGPA HANDLERS
  // ============================================================================
  const addSubject = (focusNew = false) => {
    const newId = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (focusNew) focusNextSubjectIdRef.current = newId;
    setSubjects((prev) => [
      ...prev,
      { id: newId, name: '', grade: '', credits: '', simGrade: '' },
    ]);
  };

  const removeSubject = (id) => {
    if (subjects.length <= 1) return;
    const idx = subjects.findIndex((s) => s.id === id);
    const removed = subjects[idx];
    setSubjects((prev) => prev.filter((s) => s.id !== id));
    showToast(`Removed "${removed.name || `Subject ${idx + 1}`}"`, () => {
      setSubjects((prev) => {
        const next = [...prev];
        next.splice(Math.min(idx, next.length), 0, removed);
        return next;
      });
    });
  };

  const updateSubject = (id, field, value) => {
    setSubjects((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const updated = { ...s, [field]: value };
        if (field === 'grade' && !['E', 'F', 'I'].includes(value)) {
          updated.simGrade = '';
        }
        return updated;
      })
    );
  };

  const handleSubjectKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addSubject(true);
    }
  };

  const applySimulatedGrades = () => {
    setSubjects((prev) =>
      prev.map((s) =>
        ['E', 'F', 'I'].includes(s.grade) && s.simGrade
          ? { ...s, grade: s.simGrade, simGrade: '' }
          : s
      )
    );
    showToast('Simulated reappear grades applied.');
  };

  const parsedCuimsPreview = useMemo(() => parseCuimsText(cuimsRawText), [cuimsRawText]);
  const parsedCuimsSemesterPreview = useMemo(
    () => parseCuimsSemesterResults(cuimsRawText),
    [cuimsRawText]
  );

  const closeCuimsModal = () => {
    setShowCuimsModal(false);
    setIsOcrPreview(false);
    setIsOcrReviewed(false);
  };

  const queueCgpaImageFiles = (fileList) => {
    const files = Array.from(fileList ?? []);
    if (files.length === 0) return;

    let remainingSlots = MAX_CGPA_IMAGES - cgpaImages.length;
    const accepted = [];
    let invalidTypeCount = 0;
    let oversizedCount = 0;
    let limitCount = 0;

    files.forEach((file) => {
      if (!file.type.startsWith('image/')) {
        invalidTypeCount += 1;
      } else if (file.size > MAX_IMAGE_IMPORT_SIZE) {
        oversizedCount += 1;
      } else if (remainingSlots <= 0) {
        limitCount += 1;
      } else {
        accepted.push(file);
        remainingSlots -= 1;
      }
    });

    const timestamp = Date.now();
    const newImages = accepted.map((file, index) => ({
      id: `cgpa-image-${timestamp}-${index}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      status: 'queued',
      rawText: '',
      semesters: [],
      reviewed: false,
      error: '',
    }));

    if (newImages.length) {
      setCgpaImages((prev) => [...prev, ...newImages]);
    }

    const issues = [];
    if (invalidTypeCount) issues.push(`${invalidTypeCount} file${invalidTypeCount === 1 ? '' : 's'} were not images`);
    if (oversizedCount) issues.push(`${oversizedCount} image${oversizedCount === 1 ? '' : 's'} exceeded 15 MB`);
    if (limitCount) issues.push(`The gallery accepts up to ${MAX_CGPA_IMAGES} images`);

    if (issues.length) {
      showToast(
        newImages.length
          ? `Added ${newImages.length} image${newImages.length === 1 ? '' : 's'}. ${issues.join('. ')}.`
          : `${issues.join('. ')}.`
      );
    } else if (newImages.length) {
      showToast(`Added ${newImages.length} image${newImages.length === 1 ? '' : 's'} to the review gallery.`);
    }
  };

  const updateCgpaImage = (id, updates) => {
    setCgpaImages((prev) =>
      prev.map((image) => (image.id === id ? { ...image, ...updates } : image))
    );
  };

  const removeCgpaImage = (id) => {
    const image = cgpaImages.find((item) => item.id === id);
    if (image) URL.revokeObjectURL(image.previewUrl);
    setCgpaImages((prev) => prev.filter((item) => item.id !== id));
  };

  const importCgpaImageResults = (imageIds) => {
    const selected = cgpaImages.filter(
      (image) =>
        imageIds.includes(image.id) &&
        image.status === 'ready' &&
        image.reviewed &&
        image.semesters.length > 0
    );
    const imported = selected.flatMap((image) => image.semesters);
    if (imported.length === 0) {
      showToast('Review at least one recognized image result before importing.');
      return;
    }

    setSemesters((prev) => mergeSemesterResults(prev, imported));
    setCgpaMethod('credit');
    setGeneratedCgpaSignature('');
    setCgpaImages((prev) =>
      prev.map((image) =>
        selected.some((item) => item.id === image.id)
          ? { ...image, status: 'imported' }
          : image
      )
    );
    showToast(`Added ${imported.length} semester result${imported.length === 1 ? '' : 's'} to CGPA.`);
  };

  const readCgpaImages = async () => {
    if (cgpaOcrInProgressRef.current) return;
    const queuedImages = cgpaImages.filter(
      (image) => image.status === 'queued' || image.status === 'error'
    );
    if (queuedImages.length === 0) return;

    cgpaOcrInProgressRef.current = true;
    setIsReadingCgpaImages(true);
    let worker;
    let failedCount = 0;
    let detectedSemesterCount = 0;
    const reservedResults = [];

    try {
      const { createWorker } = await import('tesseract.js');
      worker = await createWorker('eng');

      for (let index = 0; index < queuedImages.length; index += 1) {
        const image = queuedImages[index];
        updateCgpaImage(image.id, {
          status: 'reading',
          error: '',
          warning: '',
          reviewed: false,
        });
        setCgpaImageStatus(`Reading image ${index + 1} of ${queuedImages.length}`);

        try {
          const firstPass = await worker.recognize(image.file);
          let rawText = firstPass.data.text.trim();
          let confidence = Number(firstPass.data.confidence) || 0;
          let retryError = '';
          const firstSubjectCount = parseCuimsText(rawText).length;
          const firstCourseCodeCount = countCuimsCourseCodes(rawText);
          const needsRetry =
            !hasCuimsSgpa(rawText) ||
            !/\b(?:semester|sem\.?)\s*[-–:]?\s*(?:\d{1,2}|[ivx]+)\b/i.test(rawText) ||
            firstCourseCodeCount > firstSubjectCount;

          if (needsRetry) {
            try {
              const enhancedImage = await prepareCuimsImageForOcr(image.file);
              const retryPass = await worker.recognize(enhancedImage);
              const retryText = retryPass.data.text.trim();
              const retryConfidence = Number(retryPass.data.confidence) || 0;
              if (
                scoreCuimsOcrText(retryText, retryConfidence) >
                scoreCuimsOcrText(rawText, confidence)
              ) {
                rawText = retryText;
                confidence = retryConfidence;
              }
            } catch (error) {
              const detail = error instanceof Error ? error.message : 'Unknown OCR error';
              retryError = `Enhanced OCR retry failed: ${detail}`;
            }
          }

          const parsed = parseCuimsSemesterResults(rawText);
          const recognizedSubjectCount = parsed.reduce(
            (total, semester) => total + (semester.subjects?.length ?? 0),
            0
          );
          const courseCodeCount = countCuimsCourseCodes(rawText);
          const hasCompleteSubjectTable =
            recognizedSubjectCount >= 3 &&
            (!courseCodeCount || recognizedSubjectCount >= courseCodeCount);
          const hasReliableResult = hasCuimsSgpa(rawText) || hasCompleteSubjectTable;
          const imported = hasReliableResult
            ? assignMissingSemesterName(parsed, rawText, semesters, reservedResults)
            : [];
          reservedResults.push(...imported);
          detectedSemesterCount += imported.length;
          updateCgpaImage(image.id, {
            status: imported.length ? 'ready' : 'unrecognized',
            rawText,
            semesters: imported,
            reviewed: false,
            error: imported.length
              ? ''
              : retryError ||
                'The semester summary or a complete subject table could not be confirmed. Try a clearer image or enter the result manually.',
            warning: imported.length
              ? retryError ||
                (courseCodeCount > recognizedSubjectCount
                  ? `Only ${recognizedSubjectCount} of ${courseCodeCount} course rows were recognized. Check the image before importing.`
                  : '')
              : '',
            confidence,
          });
        } catch (error) {
          failedCount += 1;
          const detail = error instanceof Error ? error.message : 'Unknown OCR error';
          updateCgpaImage(image.id, {
            status: 'error',
            error: `Could not read this image: ${detail}`,
          });
        }
      }

      const readCount = queuedImages.length - failedCount;
      showToast(
        detectedSemesterCount
          ? `Read ${readCount} of ${queuedImages.length} images. Review each result before adding it.`
          : `Read ${readCount} of ${queuedImages.length} images, but no semester results were detected.`
      );
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown OCR error';
      queuedImages.forEach((image) =>
        updateCgpaImage(image.id, {
          status: 'error',
          error: `Could not start image recognition: ${detail}`,
        })
      );
      showToast(`Could not read the selected images: ${detail}`);
    } finally {
      if (worker) {
        try {
          await worker.terminate();
        } catch (error) {
          const detail = error instanceof Error ? error.message : 'Unknown worker error';
          showToast(`Could not stop image recognition cleanly: ${detail}`);
        }
      }
      cgpaOcrInProgressRef.current = false;
      setIsReadingCgpaImages(false);
      setCgpaImageStatus('');
    }
  };

  const importCuimsResults = () => {
    if (cuimsImportTarget === 'cgpa') {
      if (parsedCuimsSemesterPreview.length === 0) return;
      const importedSemesters = assignMissingSemesterName(
        parsedCuimsSemesterPreview,
        cuimsRawText,
        semesters
      );
      setSemesters((prev) => mergeSemesterResults(prev, importedSemesters));
      setCgpaMethod('credit');
      setGeneratedCgpaSignature('');
      setCuimsRawText('');
      closeCuimsModal();
      const missingCredits = importedSemesters.filter(
        (semester) => !semester.offeredCredits
      ).length;
      showToast(
        missingCredits
          ? `Added ${importedSemesters.length} semesters. Add credits to ${missingCredits} semester${missingCredits === 1 ? '' : 's'} before calculating CGPA.`
          : `Added ${importedSemesters.length} semester results from CUIMS.`
      );
      return;
    }

    if (parsedCuimsPreview.length === 0) return;
    setSubjects(parsedCuimsPreview);
    setEditingSemesterId(null);
    closeCuimsModal();
    setCuimsRawText('');
    showToast(`Imported ${parsedCuimsPreview.length} subjects from CUIMS text.`);
  };

  const processCuimsImage = async (imageFile) => {
    if (imageOcrInProgressRef.current) return;
    if (!imageFile.type.startsWith('image/')) {
      showToast('Choose an image file to read CUIMS results.');
      return;
    }
    if (imageFile.size > MAX_IMAGE_IMPORT_SIZE) {
      showToast('Choose an image smaller than 15 MB.');
      return;
    }

    imageOcrInProgressRef.current = true;
    setIsReadingImage(true);
    setIsOcrPreview(false);
    setIsOcrReviewed(false);
    setImageOcrStatus('Loading local text recognition…');
    let worker;

    try {
      const { createWorker } = await import('tesseract.js');
      worker = await createWorker('eng');
      setImageOcrStatus('Reading text from image…');
      const { data } = await worker.recognize(imageFile);
      const recognizedText = data.text.trim();

      if (!recognizedText) {
        showToast('No readable text was found. Try a clearer CUIMS screenshot.');
        return;
      }

      const target = currentPage === 'cgpa' ? 'cgpa' : 'sgpa';
      const detectedCount =
        target === 'cgpa'
          ? parseCuimsSemesterResults(recognizedText).length
          : parseCuimsText(recognizedText).length;
      setCuimsImportTarget(target);
      setCuimsRawText(recognizedText);
      setIsOcrPreview(true);
      setShowCuimsModal(true);
      showToast(
        detectedCount
          ? `Found ${detectedCount} possible ${target === 'cgpa' ? 'semesters' : 'subjects'}. Review before importing.`
          : `Text was read, but no ${target === 'cgpa' ? 'complete semester results' : 'subjects'} were detected. Review or edit it before importing.`
      );
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown OCR error';
      showToast(`Could not read this image: ${detail}`);
    } finally {
      if (worker) {
        try {
          await worker.terminate();
        } catch (error) {
          const detail = error instanceof Error ? error.message : 'Unknown worker error';
          showToast(`Could not stop image recognition cleanly: ${detail}`);
        }
      }
      imageOcrInProgressRef.current = false;
      setIsReadingImage(false);
      setImageOcrStatus('');
    }
  };

  const processCuimsImageUrl = async (rawUrl) => {
    let imageUrl;
    try {
      imageUrl = new URL(rawUrl.trim());
    } catch {
      showToast('Paste a valid image URL, or choose an image file.');
      return;
    }
    if (!['http:', 'https:'].includes(imageUrl.protocol)) {
      showToast('Image URLs must use HTTP or HTTPS.');
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 15000);
      let response;
      try {
        response = await fetch(imageUrl.href, {
          signal: controller.signal,
          credentials: 'omit',
        });
      } finally {
        window.clearTimeout(timeout);
      }
      if (!response.ok) {
        throw new Error(`The image returned status ${response.status}.`);
      }
      const contentLength = Number(response.headers.get('content-length'));
      if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_IMPORT_SIZE) {
        throw new Error('Choose an image smaller than 15 MB.');
      }
      const imageBlob = await response.blob();
      if (imageBlob.size > MAX_IMAGE_IMPORT_SIZE) {
        throw new Error('Choose an image smaller than 15 MB.');
      }
      const extension = imageUrl.pathname.match(/\.(png|jpe?g|webp|bmp|tiff?|gif)$/i)?.[1];
      const extensionType = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        webp: 'image/webp',
        bmp: 'image/bmp',
        tif: 'image/tiff',
        tiff: 'image/tiff',
        gif: 'image/gif',
      }[extension?.toLowerCase()];
      const imageType = imageBlob.type.startsWith('image/')
        ? imageBlob.type
        : extensionType || '';
      if (!imageType) {
        throw new Error('The URL did not return a recognizable image.');
      }

      const fileName =
        imageUrl.pathname.split('/').filter(Boolean).pop() || 'cuims-result-image';
      const imageFile = new File([imageBlob], fileName, { type: imageType });
      if (currentPage === 'cgpa') {
        queueCgpaImageFiles([imageFile]);
      } else {
        await processCuimsImage(imageFile);
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown network error';
      showToast(`Could not load that image URL: ${detail} If access is blocked, download the image and upload it instead.`);
    }
  };

  const handleImagePaste = (event) => {
    const imageItem = Array.from(event.clipboardData.items).find(
      (item) => item.kind === 'file' && item.type.startsWith('image/')
    );
    const imageFile = imageItem?.getAsFile();
    if (imageFile) {
      event.preventDefault();
      if (currentPage === 'cgpa') {
        queueCgpaImageFiles([imageFile]);
      } else {
        void processCuimsImage(imageFile);
      }
      return;
    }

    const pastedText =
      event.clipboardData.getData('text/uri-list') ||
      event.clipboardData.getData('text/plain');
    const pastedUrl = pastedText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line && !line.startsWith('#'));
    if (/^https?:\/\//i.test(pastedUrl || '')) {
      event.preventDefault();
      void processCuimsImageUrl(pastedUrl);
    }
  };

  const pushSgpaToCgpa = () => {
    if (!validateSgpaForAction()) return;

    const sgpaStr = sgpaStats.actualSgpa.toFixed(2);
    const offeredStr = formatNum(sgpaStats.offeredCredits);
    const earnedStr = formatNum(sgpaStats.earnedCredits);
    const snapshot = subjects.map((s) => ({ ...s }));

    if (editingSemesterId) {
      const targetSem = semesters.find((s) => s.id === editingSemesterId);
      setSemesters((prev) =>
        prev.map((s) =>
          s.id === editingSemesterId
            ? {
                ...s,
                sgpa: sgpaStr,
                offeredCredits: offeredStr,
                earnedCredits: earnedStr,
                subjects: snapshot,
              }
            : s
        )
      );
      setEditingSemesterId(null);
      setCgpaMethod('credit');
      showToast(`Updated ${targetSem?.name || 'Semester'} (${sgpaStr} SGPA).`);
      navigateTo('cgpa');
      return;
    }

    setSemesters((prev) => {
      const emptyIdx = prev.findIndex((s) => s.sgpa === '' && s.offeredCredits === '');
      if (emptyIdx !== -1) {
        return prev.map((s, idx) =>
          idx === emptyIdx
            ? {
                ...s,
                sgpa: sgpaStr,
                offeredCredits: offeredStr,
                earnedCredits: earnedStr,
                subjects: snapshot,
              }
            : s
        );
      }
      return [
        ...prev,
        {
          id: `sem-${Date.now()}`,
          name: `Semester ${prev.length + 1}`,
          sgpa: sgpaStr,
          offeredCredits: offeredStr,
          earnedCredits: earnedStr,
          subjects: snapshot,
        },
      ];
    });

    setCgpaMethod('credit');
    showToast(`Added SGPA ${sgpaStr} (${offeredStr} credits) to CGPA.`);
    navigateTo('cgpa');
  };

  const generateRecommendations = async () => {
    if (isGenerating) return false;
    if (!validateSgpaForAction()) return false;

    const requestId = ++sgpaGenerationRef.current;
    const result = sgpaStats;
    const subjectSnapshot = subjects;
    setIsGenerating(true);
    setRecommendations(null);

    await new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        sgpaGenerationTimeoutRef.current = null;
        resolve();
      }, 900);
      sgpaGenerationTimeoutRef.current = { timer, resolve };
    });

    if (requestId !== sgpaGenerationRef.current) return false;

    const current = result.actualSgpa;
    const target = Math.min(10, Math.max(7.5, current + 0.5));
    const requiredImprovement = Math.max(0, target - current);
    const lowerSubjects = subjectSnapshot
      .filter((subject) => subject.grade && subject.credits)
      .map((subject) => ({
        name: subject.name.trim() || 'Unnamed subject',
        grade: subject.grade,
        points: GRADE_POINT_MAP[subject.grade] ?? 0,
      }))
      .sort((a, b) => a.points - b.points)
      .slice(0, 2);

    setRecommendations({
      current,
      target,
      requiredImprovement,
      lowerSubjects,
    });
    setIsGenerating(false);
    setPdfGateError('');
    return true;
  };

  const handleAddToCgpa = () => {
    if (isAddingToCgpa) return;
    if (!validateSgpaForAction()) return;
    const requestId = sgpaGenerationRef.current;
    setIsAddingToCgpa(true);
    cgpaAddTimeoutRef.current = window.setTimeout(() => {
      cgpaAddTimeoutRef.current = null;
      if (requestId === sgpaGenerationRef.current) pushSgpaToCgpa();
      setIsAddingToCgpa(false);
    }, 600);
  };

  // ============================================================================
  // LIVE CGPA CALCULATIONS (3 MODES: CREDIT-BASED, QUICK UPDATE, AVERAGE)
  // ============================================================================
  const cgpaStats = useMemo(() => {
    if (cgpaMethod === 'quick') {
      const pCgpa = parseFloat(quickUpdate.prevCgpa);
      const pCred = parseFloat(quickUpdate.prevCredits);
      const nSgpa = parseFloat(quickUpdate.newSgpa);
      const nCred = parseFloat(quickUpdate.newCredits);

      const previousStarted = Boolean(
        String(quickUpdate.prevCgpa ?? '').trim() ||
        String(quickUpdate.prevCredits ?? '').trim()
      );
      const newSemesterStarted = Boolean(
        String(quickUpdate.newSgpa ?? '').trim() ||
        String(quickUpdate.newCredits ?? '').trim()
      );
      const validPrev =
        previousStarted &&
        Number.isFinite(pCgpa) &&
        pCgpa >= 0 &&
        pCgpa <= 10 &&
        Number.isFinite(pCred) &&
        pCred > 0;
      const validNew =
        newSemesterStarted &&
        Number.isFinite(nSgpa) &&
        nSgpa >= 0 &&
        nSgpa <= 10 &&
        Number.isFinite(nCred) &&
        nCred > 0;

      if (
        (previousStarted && !validPrev) ||
        (newSemesterStarted && !validNew)
      ) {
        return {
          cgpa: null,
          offeredCredits: 0,
          earnedCredits: 0,
          count: 0,
          hasInvalidInput: true,
        };
      }

      if (validPrev && validNew) {
        const totalCredits = pCred + nCred;
        const cgpa = (pCgpa * pCred + nSgpa * nCred) / totalCredits;
        return { cgpa, offeredCredits: totalCredits, earnedCredits: totalCredits, count: 2 };
      }
      if (validPrev) {
        return { cgpa: pCgpa, offeredCredits: pCred, earnedCredits: pCred, count: 1 };
      }
      if (validNew) {
        return { cgpa: nSgpa, offeredCredits: nCred, earnedCredits: nCred, count: 1 };
      }
      return {
        cgpa: null,
        offeredCredits: 0,
        earnedCredits: 0,
        count: 0,
        hasInvalidInput: false,
      };
    }

    let offeredCredits = 0;
    let earnedCredits = 0;
    let weightedSum = 0;
    let simpleSum = 0;
    let validCount = 0;
    let hasInvalidInput = false;

    semesters.forEach((sem) => {
      const s = parseFloat(sem.sgpa);
      const off = parseFloat(sem.offeredCredits);
      const earn = sem.earnedCredits === '' ? off : parseFloat(sem.earnedCredits);
      const hasSgpa = String(sem.sgpa ?? '').trim() !== '';
      const hasCredits =
        cgpaMethod === 'credit' &&
        String(sem.offeredCredits ?? '').trim() !== '';

      if (cgpaMethod === 'credit') {
        if (!hasSgpa && !hasCredits) return;
        if (
          !Number.isFinite(s) ||
          s < 0 ||
          s > 10 ||
          !Number.isFinite(off) ||
          off <= 0
        ) {
          hasInvalidInput = true;
          return;
        }
        weightedSum += s * off;
        offeredCredits += off;
        earnedCredits += Number.isFinite(earn) && earn >= 0 ? Math.min(earn, off) : off;
        validCount++;
        return;
      }

      if (!hasSgpa) return;
      if (!Number.isFinite(s) || s < 0 || s > 10) {
        hasInvalidInput = true;
        return;
      }
      simpleSum += s;
      validCount++;
    });

    const cgpa =
      hasInvalidInput
        ? null
        : cgpaMethod === 'credit'
        ? offeredCredits > 0
          ? weightedSum / offeredCredits
          : null
        : validCount > 0
        ? simpleSum / validCount
        : null;

    return {
      cgpa,
      offeredCredits,
      earnedCredits,
      count: validCount,
      hasInvalidInput,
    };
  }, [cgpaMethod, semesters, quickUpdate]);

  const cgpaInputSignature = JSON.stringify({ cgpaMethod, semesters, quickUpdate });
  const hasCgpaData =
    cgpaImages.length > 0 ||
    semesters.length > 1 ||
    semesters.some(
      (semester, index) =>
        semester.name !== DEFAULT_SEMESTERS[index]?.name ||
        Boolean(semester.sgpa || semester.offeredCredits || semester.earnedCredits) ||
        Boolean(semester.subjects?.length)
    ) ||
    Object.values(quickUpdate).some((value) => String(value ?? '').trim() !== '');
  const isCgpaCalculated =
    generatedCgpaSignature === cgpaInputSignature &&
    cgpaStats.cgpa !== null &&
    !cgpaStats.hasInvalidInput;
  const cgpaReportSemesters = useMemo(() => {
    if (cgpaMethod === 'quick') {
      const previous = String(quickUpdate.prevCgpa ?? '').trim() &&
        String(quickUpdate.prevCredits ?? '').trim()
        ? [{
            id: 'quick-previous',
            name: 'Previous semesters',
            sgpa: quickUpdate.prevCgpa,
            offeredCredits: quickUpdate.prevCredits,
          }]
        : [];
      const current = String(quickUpdate.newSgpa ?? '').trim() &&
        String(quickUpdate.newCredits ?? '').trim()
        ? [{
            id: 'quick-current',
            name: 'Current semester',
            sgpa: quickUpdate.newSgpa,
            offeredCredits: quickUpdate.newCredits,
          }]
        : [];
      return [...previous, ...current];
    }

    return semesters
      .filter((semester) => String(semester.sgpa ?? '').trim() !== '')
      .map((semester) => ({
        ...semester,
        offeredCredits: semester.offeredCredits || '--',
      }));
  }, [cgpaMethod, semesters, quickUpdate]);
  const cgpaReportSubjects = useMemo(
    () =>
      cgpaReportSemesters.flatMap((semester) =>
        (semester.subjects ?? []).map((subject) => ({
          ...subject,
          semesterId: semester.id,
          semesterName: semester.name,
        }))
      ),
    [cgpaReportSemesters]
  );

  const isSgpaCalculated =
    Boolean(recommendations) &&
    recommendations.current === sgpaStats.actualSgpa;

  const openReportPdf = (reportType) => {
    const isCalculated = reportType === 'sgpa' ? isSgpaCalculated : isCgpaCalculated;
    if (!isCalculated) {
      setPdfGateError(reportType);
      return;
    }
    setPdfGateError('');
    openPrintModal(reportType);
  };

  const validatePdfDetails = () => {
    if (!studentMeta.name.trim() || !studentMeta.uid.trim()) {
      setPdfDetailsError('Enter your name and university UID to create this report.');
      return false;
    }
    setPdfDetailsError('');
    return true;
  };

  // CGPA Handlers
  const addSemester = () => {
    const name = getNextSemesterName(semesters);
    setSemesters((prev) => [
      ...prev,
      {
        id: `sem-${Date.now()}`,
        name,
        sgpa: '',
        offeredCredits: '',
        earnedCredits: '',
        subjects: null,
      },
    ]);
  };

  const clearCgpaData = () => {
    cgpaImages.forEach((image) => URL.revokeObjectURL(image.previewUrl));
    setCgpaImages([]);
    setSemesters(DEFAULT_SEMESTERS);
    setQuickUpdate({ prevCgpa: '', prevCredits: '', newSgpa: '', newCredits: '' });
    setGeneratedCgpaSignature('');
    setCgpaImageStatus('');
    setEditingSemesterId(null);
    cancelPendingCgpaAdd();
    if (cgpaFileInputRef.current) cgpaFileInputRef.current.value = '';
    setShowClearCgpaModal(false);
    showToast('CGPA data cleared.');
  };

  const removeSemester = (id) => {
    if (semesters.length <= 1) return;
    const idx = semesters.findIndex((s) => s.id === id);
    const removed = semesters[idx];
    if (editingSemesterId === id) {
      cancelPendingCgpaAdd();
      setEditingSemesterId(null);
    }
    setSemesters((prev) => prev.filter((s) => s.id !== id));
    showToast(`Removed "${removed.name}"`, () => {
      setSemesters((prev) => {
        const next = [...prev];
        next.splice(Math.min(idx, next.length), 0, removed);
        return next;
      });
    });
  };

  const updateSemesterField = (id, field, value) => {
    if (field !== 'name') {
      const sanitized = sanitizeDecimalInput(value);
      if (sanitized === null) return;
      value = sanitized;
    }
    setSemesters((prev) =>
      prev.map((s) => (s.id === id ? { ...s, [field]: value } : s))
    );
  };

  const editSemesterSubjects = (sem) => {
    if (!sem.subjects || sem.subjects.length === 0) return;
    setSubjects(sem.subjects.map((s) => ({ ...s })));
    setEditingSemesterId(sem.id);
    showToast(`Editing subjects for ${sem.name}`);
    navigateTo('sgpa');
  };

  const fillQuickFromSgpa = () => {
    if (!validateSgpaForAction()) {
      const firstIssue = sgpaValidation.issues[0];
      showToast(
        firstIssue
          ? `Subject ${firstIssue.subjectNumber}: ${firstIssue.messages.join(' ')}`
          : 'Complete at least one subject with credits and a grade first.'
      );
      return;
    }
    setQuickUpdate((prev) => ({
      ...prev,
      newSgpa: sgpaStats.actualSgpa.toFixed(2),
      newCredits: formatNum(sgpaStats.offeredCredits),
    }));
    showToast('Filled this semester from the current SGPA.');
  };

  // ============================================================================
  // RESULT PDF EXPORT & RESET ALL
  // ============================================================================
  const generateReportPdf = async (reportType) => {
    const reportIsCgpa = reportType === 'cgpa';
    if (!validatePdfDetails()) return;
    if (reportIsCgpa ? !isCgpaCalculated : !isSgpaCalculated) {
      setShowPrintModal(false);
      setPdfGateError(reportType);
      return;
    }

    try {
      const { jsPDF } = await import('jspdf');
      const pdf = new jsPDF({ format: 'a4', unit: 'mm' });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 12;
      const contentWidth = pageWidth - margin * 2;
      const pageBottom = pageHeight - margin;
      const generatedDate = new Date().toLocaleDateString();
      const completedSubjects = subjects.filter(
        (subject) =>
          String(subject.name ?? '').trim() ||
          String(subject.credits ?? '').trim() ||
          String(subject.grade ?? '').trim()
      );
      const columns = [91, 23, 18, 30, 24];
      let y = margin;

      const drawBrandMark = (x, top, size) => {
        const unit = size / 64;
        pdf.setFillColor(9, 9, 11);
        pdf.roundedRect(x, top, size, size, 3, 3, 'F');
        pdf.setDrawColor(250, 250, 250);
        pdf.setLineWidth(size * 0.0625);
        pdf.line(x + 10 * unit, top + 47 * unit, x + 22 * unit, top + 17 * unit);
        pdf.line(x + 22 * unit, top + 17 * unit, x + 34 * unit, top + 47 * unit);
        pdf.line(x + 15 * unit, top + 35 * unit, x + 29 * unit, top + 35 * unit);
        pdf.setDrawColor(237, 23, 79);
        pdf.line(x + 39 * unit, top + 28 * unit, x + 53 * unit, top + 28 * unit);
        pdf.line(x + 39 * unit, top + 37 * unit, x + 53 * unit, top + 37 * unit);
        pdf.setLineWidth(0.2);
      };

      const drawPageHeader = (continued = false) => {
        if (!continued) {
          drawBrandMark(margin, y, 15);
          pdf.setTextColor(9, 9, 11);
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(17);
          pdf.text('GradeDass', margin + 19, y + 7);
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(8);
          pdf.setTextColor(82, 82, 91);
          pdf.text(`${reportType.toUpperCase()} RESULT SUMMARY`, margin + 19, y + 12);
          pdf.text(generatedDate, pageWidth - margin, y + 6, { align: 'right' });
          y += 19;
          pdf.setDrawColor(212, 212, 216);
          pdf.line(margin, y, pageWidth - margin, y);
          y += 6;
          pdf.setTextColor(9, 9, 11);
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(12);
          pdf.text('Chandigarh University', pageWidth / 2, y + 4, { align: 'center' });
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(8);
          pdf.setTextColor(82, 82, 91);
          pdf.text(`${reportType.toUpperCase()} result`, pageWidth / 2, y + 9, { align: 'center' });
          y += 15;
          return;
        }

        pdf.setTextColor(9, 9, 11);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(10);
        pdf.text(`GradeDass  |  ${reportType.toUpperCase()} result summary`, margin, y + 4);
        pdf.setDrawColor(212, 212, 216);
        pdf.line(margin, y + 7, pageWidth - margin, y + 7);
        y += 11;
      };

      const drawSectionBand = (label) => {
        pdf.setFillColor(224, 224, 224);
        pdf.rect(margin, y, contentWidth, 7, 'F');
        pdf.setTextColor(9, 9, 11);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.text(label, pageWidth / 2, y + 4.8, { align: 'center' });
        y += 7;
      };

      const addPage = (repeatColumns) => {
        pdf.addPage();
        y = margin;
        drawPageHeader(true);
        if (repeatColumns) repeatColumns();
      };

      const drawSubjectColumns = () => {
        pdf.setFillColor(244, 244, 244);
        pdf.rect(margin, y, contentWidth, 9, 'F');
        pdf.setTextColor(9, 9, 11);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8);
        pdf.text('Subject', margin + 3, y + 5.8);
        pdf.text('Credits', margin + columns[0] + columns[1] / 2, y + 5.8, {
          align: 'center',
        });
        pdf.text('Grade', margin + columns[0] + columns[1] + columns[2] / 2, y + 5.8, {
          align: 'center',
        });
        pdf.text(
          'Grade points',
          margin + columns[0] + columns[1] + columns[2] + columns[3] / 2,
          y + 5.8,
          { align: 'center' }
        );
        pdf.text('Status', pageWidth - margin - columns[4] / 2, y + 5.8, {
          align: 'center',
        });
        y += 9;
      };

      const drawSemesterColumns = () => {
        pdf.setFillColor(244, 244, 244);
        pdf.rect(margin, y, contentWidth, 10, 'F');
        pdf.setTextColor(9, 9, 11);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.text('Semester', margin + 3, y + 6.5);
        pdf.text('SGPA', pageWidth - margin - 62, y + 6.5, { align: 'right' });
        pdf.text('Credits', pageWidth - margin - 31, y + 6.5, { align: 'right' });
        pdf.text('Standing', pageWidth - margin - 3, y + 6.5, { align: 'right' });
        y += 10;
      };

      const cgpaSubjectColumns = [38, 73, 18, 16, 22, 19];
      const drawCgpaSubjectColumns = () => {
        pdf.setFillColor(244, 244, 244);
        pdf.rect(margin, y, contentWidth, 10, 'F');
        pdf.setTextColor(9, 9, 11);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.text('Semester', margin + 2, y + 6.5);
        pdf.text('Subject', margin + cgpaSubjectColumns[0] + 2, y + 6.5);
        pdf.text(
          'Credits',
          margin + cgpaSubjectColumns[0] + cgpaSubjectColumns[1] + cgpaSubjectColumns[2] - 2,
          y + 6.5,
          { align: 'right' }
        );
        pdf.text(
          'Grade',
          margin + cgpaSubjectColumns.slice(0, 4).reduce((sum, width) => sum + width, 0) - 2,
          y + 6.5,
          { align: 'right' }
        );
        pdf.text(
          'Points',
          margin + cgpaSubjectColumns.slice(0, 5).reduce((sum, width) => sum + width, 0) - 2,
          y + 6.5,
          { align: 'right' }
        );
        pdf.text('Status', pageWidth - margin - 2, y + 6.5, { align: 'right' });
        y += 10;
      };

      drawPageHeader();
      drawSectionBand('Personal details');
      const personalDetails = [
        ['Name', studentMeta.name.trim() || 'Not provided'],
        ['University UID', studentMeta.uid.trim() || 'Not provided'],
      ];
      personalDetails.forEach(([label, value]) => {
        const valueLines = pdf.splitTextToSize(value, contentWidth - 54);
        const rowHeight = Math.max(8, valueLines.length * 4.2 + 3.5);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8.5);
        pdf.setTextColor(39, 39, 42);
        pdf.text(label, margin + 3, y + 5.5);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(9, 9, 11);
        pdf.text(valueLines, margin + 48, y + 5.5);
        y += rowHeight;
        pdf.setDrawColor(228, 228, 231);
        pdf.line(margin, y, pageWidth - margin, y);
      });

      y += 4;
      if (reportIsCgpa) {
        drawSectionBand('Semester results');
        drawSemesterColumns();
        cgpaReportSemesters.forEach((semester) => {
          if (y + 10 > pageBottom) addPage(drawSemesterColumns);
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(9.5);
          pdf.setTextColor(9, 9, 11);
          pdf.text(String(semester.name || 'Semester'), margin + 3, y + 6.5);
          pdf.text(Number(semester.sgpa).toFixed(2), pageWidth - margin - 62, y + 6.5, {
            align: 'right',
          });
          pdf.text(
            String(semester.offeredCredits || '--'),
            pageWidth - margin - 31,
            y + 6.5,
            { align: 'right' }
          );
          pdf.text(
            getCuStanding(Number(semester.sgpa)),
            pageWidth - margin - 3,
            y + 6.5,
            { align: 'right' }
          );
          y += 10;
          pdf.setDrawColor(228, 228, 231);
          pdf.line(margin, y, pageWidth - margin, y);
        });
        if (cgpaReportSubjects.length) {
          y += 4;
          if (y + 16 > pageBottom) addPage();
          drawSectionBand('Subject details');
          drawCgpaSubjectColumns();
          cgpaReportSubjects.forEach((subject) => {
            const semesterLines = pdf.splitTextToSize(
              String(subject.semesterName || 'Semester'),
              cgpaSubjectColumns[0] - 4
            );
            const subjectLines = pdf.splitTextToSize(
              String(subject.name || 'Subject'),
              cgpaSubjectColumns[1] - 5
            );
            const rowHeight = Math.max(
              10,
              Math.max(semesterLines.length, subjectLines.length) * 4.6 + 4
            );
            if (y + rowHeight > pageBottom) addPage(drawCgpaSubjectColumns);

            const grade = String(subject.grade ?? '').trim();
            pdf.setFont('helvetica', 'normal');
            pdf.setFontSize(8.5);
            pdf.setTextColor(9, 9, 11);
            pdf.text(semesterLines, margin + 2, y + 6.5);
            pdf.text(subjectLines, margin + cgpaSubjectColumns[0] + 2, y + 6.5);
            pdf.text(
              String(subject.credits || '--'),
              margin + cgpaSubjectColumns[0] + cgpaSubjectColumns[1] + cgpaSubjectColumns[2] - 2,
              y + 6.5,
              { align: 'right' }
            );
            pdf.setFont('helvetica', 'bold');
            pdf.text(
              grade || '--',
              margin + cgpaSubjectColumns.slice(0, 4).reduce((sum, width) => sum + width, 0) - 2,
              y + 6.5,
              { align: 'right' }
            );
            pdf.setFont('helvetica', 'normal');
            pdf.text(
              grade ? String(GRADE_POINT_MAP[grade] ?? 0) : '--',
              margin + cgpaSubjectColumns.slice(0, 5).reduce((sum, width) => sum + width, 0) - 2,
              y + 6.5,
              { align: 'right' }
            );
            pdf.text(
              !grade ? 'Pending' : PASSING_GRADES.includes(grade) ? 'Pass' : 'Review',
              pageWidth - margin - 2,
              y + 6.5,
              { align: 'right' }
            );
            y += rowHeight;
            pdf.setDrawColor(228, 228, 231);
            pdf.line(margin, y, pageWidth - margin, y);
          });
        }
      } else {
        drawSectionBand('Marks details');
        drawSubjectColumns();
        const subjectRows = completedSubjects.length
          ? completedSubjects
          : [{ name: 'No subjects entered', credits: '', grade: '' }];
        subjectRows.forEach((subject, index) => {
          const subjectName = String(subject.name ?? '').trim() || `Subject ${index + 1}`;
          const nameLines = pdf.splitTextToSize(subjectName, columns[0] - 6);
          const rowHeight = Math.max(8, nameLines.length * 4.2 + 3.5);
          if (y + rowHeight > pageBottom) addPage(drawSubjectColumns);

          const grade = String(subject.grade ?? '').trim();
          const gradePoints = grade ? String(GRADE_POINT_MAP[grade] ?? 0) : '--';
          const status = !grade
            ? 'Pending'
            : PASSING_GRADES.includes(grade)
              ? 'Pass'
              : 'Review';
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(8.5);
          pdf.setTextColor(9, 9, 11);
          pdf.text(nameLines, margin + 3, y + 5.5);
          pdf.text(String(subject.credits ?? '').trim() || '--', margin + columns[0] + columns[1] - 3, y + 5.5, {
            align: 'right',
          });
          pdf.setFont('helvetica', 'bold');
          pdf.text(grade || '--', margin + columns[0] + columns[1] + columns[2] - 3, y + 5.5, {
            align: 'right',
          });
          pdf.setFont('helvetica', 'normal');
          pdf.text(
            gradePoints,
            margin + columns[0] + columns[1] + columns[2] + columns[3] - 3,
            y + 5.5,
            { align: 'right' }
          );
          pdf.text(status, pageWidth - margin - 3, y + 5.5, { align: 'right' });
          y += rowHeight;
          pdf.setDrawColor(228, 228, 231);
          pdf.line(margin, y, pageWidth - margin, y);
        });
      }

      y += 4;
      if (y + (reportIsCgpa ? 33 : 29) > pageBottom) addPage();
      drawSectionBand('Final result');
      const finalResults = reportIsCgpa
        ? [
            ['Cumulative CGPA', cgpaStats.cgpa.toFixed(2)],
            ['Semesters included', String(cgpaStats.count)],
            ['Credits attempted', cgpaMethod === 'average' ? '--' : formatNum(cgpaStats.offeredCredits)],
            ['Standing', getCuStanding(cgpaStats.cgpa)],
          ]
        : [
            ['Current SGPA', sgpaStats.actualSgpa.toFixed(2)],
            ['Credits attempted', formatNum(sgpaStats.offeredCredits)],
            ['Credits earned', formatNum(sgpaStats.earnedCredits)],
            ['Standing', getCuStanding(sgpaStats.actualSgpa)],
          ];
      const resultCellWidth = contentWidth / 2;
      const resultCellHeight = reportIsCgpa ? 13 : 11;
      finalResults.forEach(([label, value], index) => {
        const column = index % 2;
        const row = Math.floor(index / 2);
        const x = margin + column * resultCellWidth;
        const cellY = y + row * resultCellHeight;
        pdf.setDrawColor(212, 212, 216);
        pdf.rect(x, cellY, resultCellWidth, resultCellHeight);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(reportIsCgpa ? 8.5 : 7.5);
        pdf.setTextColor(82, 82, 91);
        pdf.text(label, x + 3, cellY + 4);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(reportIsCgpa ? 10 : 9);
        pdf.setTextColor(9, 9, 11);
        pdf.text(value, x + 3, cellY + (reportIsCgpa ? 10 : 9));
      });

      pdf.save(`gradedass-${reportType}-result.pdf`);
      setShowPrintModal(false);
      showToast(`${reportType.toUpperCase()} result PDF downloaded.`);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown PDF error';
      showToast(`Could not export the result PDF: ${detail}`);
    }
  };

  const confirmResetAll = () => {
    preserveInvalidSavedDataRef.current = false;
    cgpaImages.forEach((image) => URL.revokeObjectURL(image.previewUrl));
    setCgpaImages([]);
    setSubjects(DEFAULT_SUBJECTS);
    setSemesters(DEFAULT_SEMESTERS);
    setRecommendations(null);
    setIsGenerating(false);
    setIsAddingToCgpa(false);
    setEditingSemesterId(null);
    setQuickUpdate({ prevCgpa: '', prevCredits: '', newSgpa: '', newCredits: '' });
    setStudentMeta({ name: '', uid: '' });
    setCgpaMethod('credit');
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setShowResetModal(false);
    showToast('All data cleared.');
  };

  const bgPage = 'hui-page';
  const cardBg = 'theme-card border border-[var(--hui-color-border-base-primary)]';
  const elevatedBg = 'theme-raised border border-[var(--hui-color-border-base-primary)]';
  const inputCls = 'theme-input';
  const muted = 'text-[var(--hui-color-foreground-base-secondary)]';
  const borderSubtle = 'border-[var(--hui-color-border-base-primary)]';
  const primaryBtn = 'primary-action';
  const secondaryBtn = 'secondary-action';

  const editingSemesterObj = editingSemesterId
    ? semesters.find((s) => s.id === editingSemesterId)
    : null;
  const activeReportType = currentPage === 'cgpa' ? 'cgpa' : 'sgpa';

  const gradeDassAboutContent = {
    sgpa: {
      title: 'About GradeDass SGPA Calculator',
      intro: (
        <>
          <strong>GradeDass SGPA Calculator</strong> is a free online tool made for
          Chandigarh University students to calculate their Semester Grade Point Average
          accurately. It uses the university&apos;s 10-point Choice Based Credit System
          (CBCS) to turn subject credits and grades into a clear semester result.
        </>
      ),
      featureTitle: 'Key SGPA features',
      features: [
        "Based on Chandigarh University's official grading scale",
        'Add unlimited subjects with custom credit values',
        'Instant SGPA calculation with a detailed breakdown',
        'Works on mobile, tablet, and desktop devices',
        'No registration or download required',
      ],
      definitionTitle: 'What is SGPA?',
      definition: (
        <>
          SGPA (Semester Grade Point Average) measures academic performance in one
          semester. It is calculated by dividing the sum of credit-weighted grade points
          by the total credits for that semester. At Chandigarh University, SGPA is
          measured on a 10-point scale where 10 is the highest possible score.
        </>
      ),
    },
    cgpa: {
      title: 'About GradeDass CGPA Calculator',
      intro: (
        <>
          <strong>GradeDass CGPA Calculator</strong> is a free online tool for
          Chandigarh University students to calculate their Cumulative Grade Point
          Average across semesters. Combine semester results and credits to understand
          your overall academic performance on the university&apos;s 10-point scale.
        </>
      ),
      featureTitle: 'Key CGPA features',
      features: [
        'Calculates CGPA across up to eight semesters',
        'Supports credit-based, quick-update, and average methods',
        'Import semester results directly from CUIMS',
        'Works on mobile, tablet, and desktop devices',
        'No registration or download required',
      ],
      definitionTitle: 'What is CGPA?',
      definition: (
        <>
          CGPA (Cumulative Grade Point Average) represents your overall academic
          performance across all completed semesters. It is calculated by dividing the
          total credit-weighted semester scores by the total credits earned. Each
          semester&apos;s credits contribute to the final CGPA in proportion to their
          weight.
        </>
      ),
    },
    guide: {
      title: 'About GradeDass Evaluation Guide',
      intro: (
        <>
          <strong>GradeDass Evaluation Guide</strong> explains Chandigarh
          University&apos;s grading scale, assessment structure, SGPA calculation, and
          CGPA calculation in one place. Use this reference to understand how grades,
          credit values, and semester performance combine to describe academic results.
        </>
      ),
      featureTitle: 'Key evaluation features',
      features: [
        'Official Chandigarh University letter grade scale',
        'Theory and practical assessment breakdown',
        'Relative grading and promotion rules',
        'Worked SGPA and CGPA examples',
        'Clear explanation of SGPA versus CGPA',
      ],
      definitionTitle: 'SGPA and CGPA',
      definition: (
        <>
          SGPA measures academic performance within one semester, using that
          semester&apos;s subject credits and grade points. CGPA measures cumulative
          performance across completed semesters, using all accumulated credits and
          semester results. Both averages use Chandigarh University&apos;s 10-point
          Choice Based Credit System.
        </>
      ),
    },
  }[currentPage];

  const gradeDassAboutPanel = (
    <aside className="gradedass-about-panel" aria-labelledby="gradedass-about-title">
      <div className="gradedass-about-accent" aria-hidden="true" />
      <div className="gradedass-about-heading">
        <span className="gradedass-about-index">About GradeDass</span>
        <h2 id="gradedass-about-title">{gradeDassAboutContent.title}</h2>
      </div>
      <p className="gradedass-about-intro">{gradeDassAboutContent.intro}</p>

      <div className="gradedass-about-feature-grid">
        <div className="gradedass-about-feature">
          <span className="gradedass-about-feature-number">01</span>
          <div>
            <h3>{gradeDassAboutContent.featureTitle}</h3>
            <ul>
              {gradeDassAboutContent.features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="gradedass-about-feature gradedass-sgpa-explainer">
          <span className="gradedass-about-feature-number">02</span>
          <div>
            <h3>{gradeDassAboutContent.definitionTitle}</h3>
            <p>{gradeDassAboutContent.definition}</p>
          </div>
        </div>
      </div>
    </aside>
  );

  return (
    <div className={`min-h-screen font-sans antialiased ${bgPage}`} data-page={currentPage}>
      <Suspense fallback={null}>
        <SilkWaves
          speed={0.42}
          scale={isDark ? 1.12 : 1.24}
          intensity={isDark ? 0.78 : 0.62}
          shadowColor={isDark ? '#090608' : '#f7ecee'}
          redColor={isDark ? '#b7131b' : '#f21b24'}
          highlightColor={isDark ? '#ffbfc3' : '#fff2f3'}
          ambientColor={isDark ? '#52080d' : '#f4b6bb'}
          className="global-silk-waves"
        />
      </Suspense>
      {/* Print-specific CSS */}
      <style>{`
        @page { size: A4 portrait; margin: 12mm; }
        @media print {
          body * { visibility: hidden !important; }
          #cu-printable-transcript, #cu-printable-transcript * { visibility: visible !important; }
          #cu-printable-transcript {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: none !important;
            background: var(--hui-color-background-base-primary) !important;
            color: var(--hui-color-foreground-base-primary) !important;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
          }
          .no-print { display: none !important; }
        }
      `}</style>

      <input
        ref={imageFileInputRef}
        type="file"
        accept="image/*"
        onChange={(event) => {
          const imageFile = event.target.files?.[0];
          if (imageFile) {
            setCuimsImportTarget(currentPage === 'cgpa' ? 'cgpa' : 'sgpa');
            void processCuimsImage(imageFile);
          }
          event.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={cgpaFileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(event) => {
          if (event.target.files?.length) {
            queueCgpaImageFiles(event.target.files);
          }
          event.target.value = '';
        }}
        className="hidden"
      />

      {/* ====================================================================
          STICKY MINIMAL TOP NAVIGATION BAR
         ==================================================================== */}
      <header
        className="hui-header sticky top-0 z-40 border-b no-print"
      >
        <div className="site-header-inner max-w-6xl mx-auto flex items-center justify-between">
          {/* Brand */}
          <button
            onClick={() => navigateTo('sgpa')}
            className="site-brand order-1 flex items-center text-left focus:outline-none shrink-0"
          >
            <img src="/gradedass.svg" alt="" className="site-brand-mark shrink-0" />
            <div>
              <div className="site-brand-name font-bold leading-none">
                GradeDass
              </div>
              <div className={`site-brand-subtitle mt-0.5 ${muted}`}>
                Chandigarh University
              </div>
            </div>
          </button>

          {/* Anchor Links */}
          <nav className="site-main-nav hidden order-3 items-center justify-center gap-1 md:order-2 md:flex" aria-label="Main navigation">
            {[
              { label: 'SGPA', page: 'sgpa' },
              { label: 'CGPA', page: 'cgpa' },
              { label: 'Guide', page: 'guide' },
            ].map(({ label, page }) => (
              <button
                key={page}
                type="button"
                onClick={() => navigateTo(page)}
                aria-current={currentPage === page ? 'page' : undefined}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  currentPage === page
                    ? primaryBtn
                    : muted
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Utility Controls */}
          <div className="site-utility-controls order-2 ml-auto flex items-center gap-1.5 sm:gap-2 md:order-3">
            {currentPage !== 'guide' && (
              <>
                <button
                  onClick={() => openReportPdf(activeReportType)}
                  title={`Download ${activeReportType.toUpperCase()} result PDF`}
                  className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors ${secondaryBtn}`}
                  aria-label={`Download ${activeReportType.toUpperCase()} result PDF`}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">{activeReportType.toUpperCase()} PDF</span>
                </button>
                <button
                  onClick={() => openReportPdf(activeReportType)}
                  title={`Print ${activeReportType.toUpperCase()} result`}
                  className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors ${secondaryBtn}`}
                  aria-label={`Print ${activeReportType.toUpperCase()} result PDF`}
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Print</span>
                </button>
              </>
            )}
            <div className="theme-control theme-switcher" aria-label="Color theme">
              <button
                type="button"
                aria-label="Use day mode"
                aria-pressed={themePreference === 'light'}
                onClick={() => changeThemePreference('light')}
                className={themePreference === 'light' ? 'is-active' : ''}
              >
                <Sun className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Use night mode"
                aria-pressed={themePreference === 'dark'}
                onClick={() => changeThemePreference('dark')}
                className={themePreference === 'dark' ? 'is-active' : ''}
              >
                <Moon className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className={`md:hidden p-2 rounded-lg border ${secondaryBtn}`}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>
        {mobileMenuOpen && (
          <nav
            id="mobile-navigation"
            className="hui-mobile-navigation md:hidden border-t px-4 py-3"
            aria-label="Mobile navigation"
          >
            <div className="mx-auto flex max-w-6xl flex-col gap-1">
              {[
                { label: 'SGPA Calculator', page: 'sgpa' },
                { label: 'CGPA Calculator', page: 'cgpa' },
                { label: 'Evaluation Guide', page: 'guide' },
              ].map(({ label, page }) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => navigateTo(page)}
                  aria-current={currentPage === page ? 'page' : undefined}
                  className={`w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                    currentPage === page
                      ? primaryBtn
                      : muted
                  }`}
                >
                  {label}
                </button>
              ))}
              {currentPage !== 'guide' && (
                <div className={`mt-2 grid grid-cols-2 gap-2 border-t pt-3 ${borderSubtle}`}>
                <button
                  type="button"
                  onClick={() => {
                    openReportPdf(activeReportType);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center justify-center gap-2 rounded-lg border px-2 py-2 text-xs font-medium ${secondaryBtn}`}
                >
                  <Download className="h-4 w-4" />
                  {activeReportType.toUpperCase()} PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openReportPdf(activeReportType);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center justify-center gap-2 rounded-lg border px-2 py-2 text-xs font-medium ${secondaryBtn}`}
                >
                  <Printer className="h-4 w-4" />
                  Print
                </button>
                </div>
              )}
            </div>
          </nav>
        )}
      </header>

      {/* ====================================================================
          MAIN CONTENT
         ==================================================================== */}
      <main className="hui-content mx-auto space-y-12 no-print">

        {/* ==================================================================
            SGPA CALCULATOR PAGE
           ================================================================== */}
        {currentPage === 'sgpa' && (
        <section id="sgpa" className="scroll-mt-24">
          <section className="home-hero mb-12" aria-labelledby="home-hero-title">
            <div className="hero-copy-block">
              <div className="hero-kicker">
                <span className="hero-kicker-dot" aria-hidden="true" />
                Chandigarh University grade calculator
              </div>
              <h1 id="home-hero-title" className="hero-title">
                Know where your <span>semester</span> stands
              </h1>
              <p className="hero-copy">
                Calculate a credit-weighted SGPA, review your semester history, and
                understand the grade points behind your result.
              </p>
              <div className="hero-actions">
                <a className="hero-cta" href="#sgpa-form">
                  Calculate SGPA <ArrowDown className="inline h-4 w-4" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  className="hero-cta hero-cta-secondary"
                  onClick={() => navigateTo('cgpa')}
                >
                  Calculate CGPA
                </button>
              </div>
            </div>
            <aside className="hero-grade-card" aria-label="Chandigarh University grade point scale">
              <h2 className="hero-grade-card-title">Grade point scale</h2>
              <p className="hero-grade-card-copy">
                Each subject contributes according to its credits
              </p>
              <div className="hero-grade-scale">
                {CU_GRADES.slice(0, 4).map((grade) => (
                  <div className="hero-grade-row" key={grade.grade}>
                    <span className="hero-grade-letter">{grade.grade}</span>
                    <span className="hero-grade-performance">{grade.performance}</span>
                    <span className="hero-grade-points">{grade.points} points</span>
                  </div>
                ))}
              </div>
              <p className="hero-grade-footnote">Subject credits × grade points</p>
            </aside>
          </section>

          <div className="section-intro flex flex-col md:flex-row md:items-end md:justify-between gap-4">
            <div>
              <div className="section-eyebrow">Semester calculation</div>
              <h2 className="section-title">SGPA calculator</h2>
              <p className="section-description">
                Enter your courses or import a result from CUIMS
              </p>
            </div>

            {/* Quick-Fill Toolbar */}
            <div className="flex w-full flex-wrap items-center justify-end gap-2 md:w-auto">
              <div className="cuims-action-wrap">
                <button
                  onClick={() => {
                    setCuimsImportTarget('sgpa');
                    setIsOcrPreview(false);
                    setIsOcrReviewed(false);
                    setShowCuimsModal(true);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${secondaryBtn}`}
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Paste CUIMS Result</span>
                </button>
                <GlassBadge className="cuims-recommended">Recommended</GlassBadge>
              </div>
            </div>
          </div>

          {/* Editing Semester Banner */}
          {editingSemesterObj && (
            <div
              className={`mb-5 px-4 py-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${cardBg}`}
            >
              <div className="text-xs font-medium flex items-center gap-2">
                <Edit3 className="w-3.5 h-3.5" />
                <span>
                  Editing linked subjects for <strong>{editingSemesterObj.name}</strong>
                </span>
              </div>
              <button
                onClick={() => {
                  cancelPendingCgpaAdd();
                  setEditingSemesterId(null);
                }}
                className={`text-xs font-semibold underline underline-offset-4 ${muted}`}
              >
                Cancel Edit
              </button>
            </div>
          )}

          <div
            className={`image-import-panel ${
              isImageDragOver ? 'is-dragging' : ''
            } ${isReadingImage ? 'is-reading' : ''}`}
            onPaste={handleImagePaste}
            onDragOver={(event) => {
              event.preventDefault();
              if (!isReadingImage) setIsImageDragOver(true);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                setIsImageDragOver(false);
              }
            }}
            onDrop={(event) => {
              event.preventDefault();
              setIsImageDragOver(false);
              if (isReadingImage) return;
              const imageFile = event.dataTransfer.files?.[0];
              if (imageFile) {
                void processCuimsImage(imageFile);
                return;
              }
              const droppedUrl =
                event.dataTransfer.getData('text/uri-list') ||
                event.dataTransfer.getData('text/plain');
              if (/^https?:\/\//i.test(droppedUrl.trim())) {
                void processCuimsImageUrl(droppedUrl);
              }
            }}
            onKeyDown={(event) => {
              if (
                event.target === event.currentTarget &&
                (event.key === 'Enter' || event.key === ' ')
              ) {
                event.preventDefault();
                imageFileInputRef.current?.click();
              }
            }}
            tabIndex={0}
            role="group"
            aria-label="Upload or paste a CUIMS result image"
            aria-busy={isReadingImage}
          >
            <GlassBadge className="cuims-recommended">Recommended</GlassBadge>
            <div className="image-import-copy">
              <p className="image-import-title">Upload a CUIMS result image</p>
              <p className="image-import-description">
                We’ll read the subjects, credits, and grades for you
              </p>
            </div>
            <button
              type="button"
              className="image-import-button"
              onClick={() => imageFileInputRef.current?.click()}
              disabled={isReadingImage}
            >
              <Upload className="h-5 w-5" aria-hidden="true" />
              <span>{isReadingImage ? 'Reading image…' : 'Upload image'}</span>
            </button>
            <p className="image-import-hint">or drop a file here</p>
            <p className="image-import-shortcut">
              Focus this area, then press Ctrl+V to paste an image or URL
            </p>
            <p className="image-import-status" role="status" aria-live="polite">
              {imageOcrStatus}
            </p>
          </div>

          <div id="sgpa-form" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Keyboard-First Subject List */}
            <div className="lg:col-span-8 space-y-2.5">
              <div
                className={`hidden sm:grid grid-cols-12 gap-3 px-4 text-[10px] font-bold uppercase tracking-wider ${muted}`}
              >
                <div className="col-span-5">Subject Name</div>
                <div className="col-span-3">Credits</div>
                <div className="col-span-3">Grade</div>
                <div className="col-span-1" />
              </div>

              {subjects.map((sub, index) => {
                const isSpecial = ['E', 'F', 'I'].includes(sub.grade);
                const fieldErrors = showSgpaValidation
                  ? sgpaValidation.errorsById[sub.id]
                  : null;
                const creditsErrorId = `subject-credits-error-${sub.id}`;
                const gradeErrorId = `subject-grade-error-${sub.id}`;
                return (
                  <div
                    key={sub.id}
                    className={`rounded-xl border transition-colors ${cardBg}`}
                  >
                    <div className="p-3 sm:px-4 sm:py-3 grid grid-cols-12 gap-2.5 sm:gap-3 items-center">
                      {/* Subject Name */}
                      <div className="col-span-11 sm:col-span-5">
                        <label
                          htmlFor={`subject-name-${sub.id}`}
                          className={`mb-1 block text-xs font-medium sm:hidden ${muted}`}
                        >
                          Subject Name
                        </label>
                        <input
                          id={`subject-name-${sub.id}`}
                          ref={(el) => (subjectInputRefs.current[sub.id] = el)}
                          type="text"
                          value={sub.name}
                          onChange={(e) => updateSubject(sub.id, 'name', e.target.value)}
                          onKeyDown={handleSubjectKeyDown}
                          placeholder={`Subject ${index + 1} name`}
                          className={`w-full px-3 py-2 rounded-lg border text-sm font-medium outline-none transition-colors ${inputCls}`}
                        />
                      </div>

                      {/* Mobile Delete */}
                      <div className="col-span-1 flex justify-end sm:hidden">
                        {subjects.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeSubject(sub.id)}
                            aria-label={`Remove Subject ${index + 1}`}
                            className={`p-1.5 rounded-md ${muted}`}
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Credits */}
                      <div className="col-span-6 sm:col-span-3">
                        <span className={`mb-1 block text-xs font-medium sm:hidden ${muted}`}>
                          Credits
                        </span>
                        <CreditSelect
                          value={sub.credits}
                          onChange={(val) => updateSubject(sub.id, 'credits', val)}
                          placeholder="Select"
                          ariaLabel={`Subject ${index + 1} Credits`}
                          id={`subject-credits-${sub.id}`}
                          ariaInvalid={Boolean(fieldErrors?.credits)}
                          ariaDescribedBy={fieldErrors?.credits ? creditsErrorId : undefined}
                          hasError={Boolean(fieldErrors?.credits)}
                        />
                        {fieldErrors?.credits && (
                          <p id={creditsErrorId} className="subject-field-error" role="alert">
                            {fieldErrors.credits}
                          </p>
                        )}
                      </div>

                      {/* Grade Select */}
                      <div className="col-span-6 sm:col-span-3">
                        <span className={`mb-1 block text-xs font-medium sm:hidden ${muted}`}>
                          Grade
                        </span>
                        <GlassSelect
                          ariaLabel={`Subject ${index + 1} Grade`}
                          placeholder="Select"
                          value={sub.grade}
                          onValueChange={(grade) => updateSubject(sub.id, 'grade', grade)}
                          id={`subject-grade-${sub.id}`}
                          ariaInvalid={Boolean(fieldErrors?.grade)}
                          ariaDescribedBy={fieldErrors?.grade ? gradeErrorId : undefined}
                          className={fieldErrors?.grade ? 'has-error' : ''}
                          options={CU_GRADES.map((grade) => ({
                            value: grade.grade,
                            label: `${grade.grade} (${grade.points})`,
                          }))}
                        />
                        {fieldErrors?.grade && (
                          <p id={gradeErrorId} className="subject-field-error" role="alert">
                            {fieldErrors.grade}
                          </p>
                        )}
                      </div>

                      {/* Desktop Delete */}
                      <div className="hidden sm:flex sm:col-span-1 justify-end">
                        {subjects.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeSubject(sub.id)}
                            aria-label={`Remove Subject ${index + 1}`}
                            className={`p-1.5 rounded-md transition-colors ${muted}`}
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline Reappear / Improvement Simulator for E, F, I grades */}
                    {isSpecial && (
                      <div
                        className={`px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${borderSubtle} bg-[var(--hui-color-background-base-primary)]`}
                      >
                        <div className={`flex items-center gap-1.5 ${muted}`}>
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            <strong>{sub.grade} Grade (0 pts):</strong> Simulate clearing with:
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          {PASSING_GRADES.map((pg) => {
                            const active = sub.simGrade === pg;
                            return (
                              <button
                                key={pg}
                                type="button"
                                onClick={() =>
                                  updateSubject(sub.id, 'simGrade', active ? '' : pg)
                                }
                                className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold border transition-colors ${
                                  active ? primaryBtn : secondaryBtn
                                }`}
                              >
                                {pg}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => addSubject(true)}
                className={`w-full py-3 px-4 rounded-xl border text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors ${secondaryBtn}`}
              >
                <Plus className="w-4 h-4" />
                Add subject
              </button>
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setShowResetModal(true)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${secondaryBtn}`}
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Reset All</span>
                </button>
              </div>

              {/* Official CU Advisory for E / F / I */}
              {sgpaStats.specialGrades.length > 0 && (
                <div
                  className={`mt-3 p-4 rounded-r-xl border border-l-4 theme-card ${borderSubtle} border-l-[var(--hui-color-border-accent-emphasis)]`}
                >
                  <div className="text-[11px] font-bold uppercase tracking-wider mb-1.5">
                    Chandigarh University Reappear / Attendance Rules
                  </div>
                  <ul className={`space-y-1 text-xs leading-relaxed ${muted}`}>
                    {sgpaStats.specialGrades.includes('E') && (
                      <li>
                        <strong>E (Exposed):</strong>{' '}
                        ≥75% attendance met, missed End Sem Exam. Re-appear by paying exam fee only, or opt for internal-marks grade.
                      </li>
                    )}
                    {sgpaStats.specialGrades.includes('F') && (
                      <li>
                        <strong>F (Fail):</strong>{' '}
                        ≥75% attendance met, low marks. Must re-appear in the exam by paying examination fee only.
                      </li>
                    )}
                    {sgpaStats.specialGrades.includes('I') && (
                      <li>
                        <strong>I (Incomplete):</strong>{' '}
                        Below 75% attendance. Must re-register for the course when offered by paying paper-wise fee.
                      </li>
                    )}
                  </ul>
                </div>
              )}
            </div>

            {/* Right: Sticky SGPA Result Card */}
            <div className={`lg:col-span-4 lg:sticky lg:top-24 p-6 rounded-xl border ${elevatedBg}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Activity className="w-4 h-4" />
                  <span>Your SGPA</span>
                </div>
                {recommendations && (
                  <span className={`text-[11px] font-medium ${muted}`}>
                    {getCuStanding(sgpaStats.actualSgpa)}
                  </span>
                )}
              </div>

              {isGenerating ? (
                <div
                  className="sgpa-result-skeleton"
                  aria-label="Calculating SGPA"
                  aria-busy="true"
                >
                  <div className="sgpa-skeleton-ring">
                    <span className="skeleton-line" />
                  </div>
                  <span className="skeleton-line sgpa-skeleton-standing" />
                </div>
              ) : recommendations ? (
                <ResultRing value={sgpaStats.actualSgpa} />
              ) : (
                <div className={`sgpa-result-prompt ${muted}`}>
                  Select subject credits and grades, then generate to see your SGPA
                </div>
              )}

              {/* Reappear Simulation Comparison Box */}
              {recommendations && sgpaStats.hasSimulation && sgpaStats.simSgpa !== null && (
                <div className={`mb-4 p-3.5 rounded-lg border ${cardBg}`}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className={`font-semibold ${muted}`}>Simulated SGPA</span>
                    <span className="font-mono font-bold">
                      {sgpaStats.simSgpa.toFixed(2)}{' '}
                      <span className={muted}>(+{sgpaStats.delta.toFixed(2)})</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={applySimulatedGrades}
                    className={`mt-2 w-full py-1.5 px-3 rounded-md border text-[11px] font-semibold transition-colors ${secondaryBtn}`}
                  >
                    Apply Simulated Grades
                  </button>
                </div>
              )}

              {/* Primary CTA: Add / Update CGPA */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={isAddingToCgpa}
                  onClick={handleAddToCgpa}
                  className={`py-3 px-4 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 ${secondaryBtn}`}
                >
                  {isAddingToCgpa ? (
                    <>
                      <span className="loading-dots" aria-hidden="true"><i /><i /><i /></span>
                      Adding
                    </>
                  ) : (
                    <>
                      <span>{editingSemesterObj ? `Update ${editingSemesterObj.name}` : 'Add to CGPA'}</span>
                      <ArrowDown className="w-4 h-4" />
                    </>
                  )}
                </button>
                <GlassActionButton
                  size="lg"
                  resetKey={subjects}
                  pendingLabel="Generating"
                  successLabel="Generated"
                  onAction={async () => {
                    return generateRecommendations();
                  }}
                  onError={(error) => {
                    showToast(
                      error instanceof Error
                        ? `Could not generate SGPA: ${error.message}`
                        : 'Could not generate SGPA. Please try again.'
                    );
                  }}
                >
                  Generate
                </GlassActionButton>
              </div>
              {showSgpaValidation && !sgpaValidation.isValid && (
                <div
                  className="sgpa-validation-summary"
                  role="alert"
                  aria-live="assertive"
                >
                  <p className="sgpa-validation-title">Could not generate SGPA</p>
                  <p>Complete the highlighted fields:</p>
                  <ul>
                    {sgpaValidation.issues.map((issue) => (
                      <li key={issue.subjectNumber}>
                        <strong>Subject {issue.subjectNumber}:</strong>{' '}
                        {issue.messages.join(' ')}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {pdfGateError === 'sgpa' && (
                <div className="pdf-gate-error mt-3" role="alert" aria-live="assertive">
                  Calculate your SGPA first, then download the SGPA report.
                </div>
              )}
            </div>
          </div>

          {(isGenerating || recommendations) && (
            <div className={`mt-6 p-5 sm:p-6 rounded-2xl border ${elevatedBg}`}>
              {isGenerating ? (
                <div className="recommendation-skeleton" aria-label="Generating recommendations">
                  <div className="skeleton-line skeleton-title" />
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-5">
                    {[0, 1, 2].map((item) => (
                      <div key={item} className="skeleton-card">
                        <div className="skeleton-line skeleton-short" />
                        <div className="skeleton-line skeleton-medium" />
                        <div className="skeleton-line skeleton-long" />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="recommendation-results">
                  <div className="flex items-end justify-between gap-4 mb-5">
                    <div>
                      <div className={`text-[11px] font-semibold uppercase tracking-[0.16em] ${muted}`}>Personal study plan</div>
                      <h3 className="text-xl sm:text-2xl font-bold mt-1">Improve your next semester</h3>
                    </div>
                    <div className="text-right">
                      <div className={`text-xs ${muted}`}>Next target</div>
                      <div className="text-2xl font-mono font-bold tabular-nums">{recommendations.target.toFixed(2)}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className={`p-4 rounded-xl border ${cardBg}`}>
                      <div className={`text-xs font-semibold ${muted}`}>Current result</div>
                      <div className="text-2xl font-mono font-bold tabular-nums mt-2">{recommendations.current.toFixed(2)}</div>
                      <p className={`text-xs leading-relaxed mt-2 ${muted}`}>This is the weighted result of your entered subjects.</p>
                    </div>
                    <div className={`p-4 rounded-xl border ${cardBg}`}>
                      <div className={`text-xs font-semibold ${muted}`}>Subject focus</div>
                      {recommendations.lowerSubjects.length > 0 ? (
                        <div className="mt-2 space-y-1.5">
                          {recommendations.lowerSubjects.map((subject) => (
                            <div key={`${subject.name}-${subject.grade}`} className="flex items-center justify-between text-xs">
                              <span className="truncate pr-3">{subject.name}</span>
                              <span className="font-mono font-bold">{subject.grade}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className={`text-xs leading-relaxed mt-2 ${muted}`}>Add subject names to get a clearer focus.</p>
                      )}
                    </div>
                    <div className={`p-4 rounded-xl border ${cardBg}`}>
                      <div className={`text-xs font-semibold ${muted}`}>Next step</div>
                      <p className="text-sm font-semibold leading-relaxed mt-2">
                        Aim for SGPA {recommendations.target.toFixed(2)} next semester
                        {recommendations.requiredImprovement > 0
                          ? `, an improvement of ${recommendations.requiredImprovement.toFixed(2)} points`
                          : ''}.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Formula Bar */}
          <div
            className={`mt-6 p-3.5 sm:px-5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${cardBg}`}
          >
            <div className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${muted}`}>
              <span className="text-base font-mono">Σ</span>
              <span>SGPA formula</span>
            </div>
            <div className={`px-3.5 py-1.5 rounded-lg border font-mono text-xs ${elevatedBg}`}>
              SGPA = Σ(Credits × Grade Point) / Σ(Credits)
            </div>
          </div>
          {gradeDassAboutPanel}
        </section>
        )}

        {/* ==================================================================
            CGPA CALCULATOR PAGE
           ================================================================== */}
        {currentPage === 'cgpa' && (
        <section id="cgpa" className="scroll-mt-24">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <h1 className="text-2xl sm:text-3xl font-semibold">
              Calculate your CGPA across semesters
            </h1>
            <p className={`mt-2 text-sm sm:text-base ${muted}`}>
              Add all eight semesters, paste a full CUIMS result, or review results from up to 10 images.
            </p>
          </div>

          {/* 3-Mode Segmented Switcher */}
          <div className="flex justify-center mb-8">
            <div className={`inline-flex flex-wrap justify-center p-1 rounded-xl border gap-1 ${cardBg}`}>
              {[
                { id: 'credit', label: 'Credit-Based' },
                { id: 'quick', label: 'Quick Update' },
                { id: 'average', label: 'Average Method' },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => setCgpaMethod(m.id)}
                  className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                    cgpaMethod === m.id
                      ? primaryBtn
                      : muted
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <section aria-labelledby="cgpa-image-upload-title" className="mb-6">
            <div
              className={`image-import-panel cgpa-image-panel ${
                isImageDragOver ? 'is-dragging' : ''
              } ${
                isReadingCgpaImages ? 'is-reading' : ''
              }`}
              onPaste={handleImagePaste}
              onDragOver={(event) => {
                event.preventDefault();
                if (!isReadingCgpaImages) setIsImageDragOver(true);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                  setIsImageDragOver(false);
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                setIsImageDragOver(false);
                if (!isReadingCgpaImages) queueCgpaImageFiles(event.dataTransfer.files);
              }}
              onKeyDown={(event) => {
                if (
                  event.target === event.currentTarget &&
                  (event.key === 'Enter' || event.key === ' ')
                ) {
                  event.preventDefault();
                  cgpaFileInputRef.current?.click();
                }
              }}
              tabIndex={0}
              role="group"
              aria-label="Upload up to 10 CUIMS result images"
              aria-busy={isReadingCgpaImages}
            >
              <GlassBadge className="cuims-recommended">Recommended</GlassBadge>
              <div className="image-import-copy">
                <h3 id="cgpa-image-upload-title" className="image-import-title">
                  Upload CUIMS result images
                </h3>
                <p className="image-import-description">
                  Add up to 10 semester images. Your images stay visible here while you review them.
                </p>
              </div>
              <button
                type="button"
                className="image-import-button"
                onClick={() => cgpaFileInputRef.current?.click()}
                disabled={isReadingCgpaImages || cgpaImages.length >= MAX_CGPA_IMAGES}
              >
                <Upload className="h-5 w-5" aria-hidden="true" />
                <span>Choose images</span>
              </button>
              <button
                type="button"
                onClick={() => setShowClearCgpaModal(true)}
                disabled={!hasCgpaData || isReadingCgpaImages}
                className="danger-action inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Clear Data
              </button>
              <p className="image-import-hint">
                or drop up to {MAX_CGPA_IMAGES} images here
              </p>
              <p className="image-import-shortcut">
                Focus this area, then press Ctrl+V to paste an image
              </p>
              <p className="image-import-status" role="status" aria-live="polite">
                {cgpaImageStatus || `${cgpaImages.length} of ${MAX_CGPA_IMAGES} images selected`}
              </p>
            </div>

            {cgpaImages.length > 0 && (
              <div className={`cgpa-image-gallery rounded-2xl border p-4 sm:p-5 ${cardBg}`}>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold">Selected result images</h3>
                    <p className={`mt-1 text-xs ${muted}`}>
                      Read images, check each result, then add one or all reviewed semesters.
                    </p>
                  </div>
                  <span className={`font-mono text-xs tabular-nums ${muted}`}>
                    {cgpaImages.length}/{MAX_CGPA_IMAGES}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {cgpaImages.map((image, index) => (
                    <article
                      key={image.id}
                      className={`cgpa-image-card rounded-xl border p-3 ${elevatedBg}`}
                    >
                      <div className="relative">
                        <img
                          src={image.previewUrl}
                          alt={`Uploaded result image ${index + 1}: ${image.file.name}`}
                          className="cgpa-image-preview"
                        />
                        <button
                          type="button"
                          onClick={() => removeCgpaImage(image.id)}
                          disabled={isReadingCgpaImages}
                          aria-label={`Remove ${image.file.name}`}
                          className={`absolute right-2 top-2 rounded-md border p-1.5 ${secondaryBtn} disabled:opacity-50`}
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-3 flex items-start justify-between gap-2">
                        <p className="min-w-0 break-all text-xs font-medium" title={image.file.name}>
                          {image.file.name}
                        </p>
                        <span className={`shrink-0 text-[11px] ${muted}`}>
                          {image.status === 'queued' && 'Ready to read'}
                          {image.status === 'reading' && 'Reading'}
                          {image.status === 'ready' && 'Review needed'}
                          {image.status === 'imported' && 'Added to CGPA'}
                          {image.status === 'unrecognized' && 'Needs manual entry'}
                          {image.status === 'error' && 'Could not read'}
                        </span>
                      </div>

                      {image.semesters.length > 0 && (
                        <div className="mt-3 space-y-2">
                          {image.semesters.map((semester) => (
                            <div
                              key={semester.id}
                              className={`rounded-lg border p-2.5 text-xs ${cardBg} ${borderSubtle}`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold">{semester.name}</span>
                                <span className="font-mono tabular-nums">SGPA {semester.sgpa}</span>
                              </div>
                              <div className={`mt-1 ${muted}`}>
                                {semester.offeredCredits || 'Credits needed'}
                                {semester.offeredCredits ? ' credits' : ''}
                                {' · '}
                                {semester.subjects?.length ?? 0} subjects detected
                              </div>
                              {semester.subjects?.length > 0 && (
                                <ul className={`mt-2 space-y-1 border-t pt-2 ${borderSubtle}`}>
                                  {semester.subjects.map((subject) => (
                                    <li
                                      key={subject.id}
                                      className="flex items-start justify-between gap-2"
                                    >
                                      <span className="break-all">{subject.name}</span>
                                      <span className="shrink-0 font-mono">
                                        {subject.credits || '--'} cr · {subject.grade}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {image.error && (
                        <p className="image-status-error mt-2 text-xs" role="status">
                          {image.error}
                        </p>
                      )}
                      {image.warning && (
                        <p
                          className="image-status-warning mt-2 text-xs"
                          role="status"
                        >
                          {image.warning}
                        </p>
                      )}

                      {image.rawText && (
                        <details className="mt-2">
                          <summary className={`cursor-pointer text-xs ${muted}`}>
                            View extracted text
                          </summary>
                          <pre className={`mt-2 max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-lg border p-2 text-[11px] ${cardBg} ${borderSubtle}`}>
                            {image.rawText}
                          </pre>
                        </details>
                      )}

                      {image.status === 'ready' && (
                        <>
                          <label className="mt-3 flex items-start gap-2 text-xs">
                            <input
                              type="checkbox"
                              checked={image.reviewed}
                              onChange={(event) =>
                                updateCgpaImage(image.id, { reviewed: event.target.checked })
                              }
                              className="accent-check mt-0.5"
                            />
                            <span>Check this result against the image</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => importCgpaImageResults([image.id])}
                            disabled={!image.reviewed}
                            className={`mt-3 w-full rounded-lg border px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${secondaryBtn}`}
                          >
                            Add {image.semesters.length} semester
                            {image.semesters.length === 1 ? '' : 's'}
                          </button>
                        </>
                      )}
                    </article>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  {cgpaImages.some(
                    (image) => image.status === 'queued' || image.status === 'error'
                  ) && (
                    <button
                      type="button"
                      onClick={readCgpaImages}
                      disabled={isReadingCgpaImages}
                      className={`rounded-lg border px-4 py-2 text-xs font-semibold disabled:opacity-50 ${secondaryBtn}`}
                    >
                      {isReadingCgpaImages ? 'Reading images…' : 'Read selected images'}
                    </button>
                  )}
                  {cgpaImages.some(
                    (image) => image.status === 'ready' && image.reviewed
                  ) && (
                    <button
                      type="button"
                      onClick={() =>
                        importCgpaImageResults(
                          cgpaImages
                            .filter((image) => image.status === 'ready' && image.reviewed)
                            .map((image) => image.id)
                        )
                      }
                      className={`rounded-lg px-4 py-2 text-xs font-semibold ${primaryBtn}`}
                    >
                      Add all reviewed results
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          <section
            aria-labelledby="cgpa-paste-title"
            className={`mb-6 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 ${cardBg}`}
          >
            <div>
              <h3 id="cgpa-paste-title" className="text-sm font-semibold">
                Paste CUIMS results
              </h3>
              <p className={`mt-1 text-xs ${muted}`}>
                Paste all semesters together or add one semester at a time. Existing semesters are preserved.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCuimsImportTarget('cgpa');
                setIsOcrPreview(false);
                setIsOcrReviewed(false);
                setShowCuimsModal(true);
              }}
              className={`inline-flex shrink-0 self-end items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-semibold transition-colors sm:self-auto ${secondaryBtn}`}
            >
              <ClipboardPaste className="h-4 w-4" />
              Paste a result
            </button>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Semester Inputs or Quick Update */}
            <div className="lg:col-span-8 space-y-4">
              {cgpaMethod === 'quick' ? (
                <div className={`p-6 rounded-xl border space-y-5 ${cardBg}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold">Current CGPA + This Semester</h3>
                      <p className={`text-xs mt-0.5 ${muted}`}>
                        Update your CGPA in 4 fields without re-entering past semesters.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={fillQuickFromSgpa}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${secondaryBtn}`}
                    >
                      Fill from current SGPA
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="quick-previous-cgpa" className={`block text-[10px] font-bold uppercase tracking-wider mb-1.5 ${muted}`}>
                        Previous CGPA
                      </label>
                      <input
                        id="quick-previous-cgpa"
                        type="text"
                        inputMode="decimal"
                        placeholder="Enter CGPA (e.g. 7.85)"
                        value={quickUpdate.prevCgpa}
                        onChange={(e) => {
                          const s = sanitizeDecimalInput(e.target.value);
                          if (s !== null) setQuickUpdate((p) => ({ ...p, prevCgpa: s }));
                        }}
                        className={`w-full px-3 py-2.5 rounded-lg border text-sm font-mono font-medium outline-none tabular-nums ${inputCls}`}
                      />
                    </div>
                    <div>
                      <label htmlFor="quick-previous-credits" className={`block text-[10px] font-bold uppercase tracking-wider mb-1.5 ${muted}`}>
                        Total Previous Credits
                      </label>
                      <input
                        id="quick-previous-credits"
                        type="text"
                        inputMode="decimal"
                        placeholder="Enter credits (e.g. 68)"
                        value={quickUpdate.prevCredits}
                        onChange={(e) => {
                          const s = sanitizeDecimalInput(e.target.value);
                          if (s !== null) setQuickUpdate((p) => ({ ...p, prevCredits: s }));
                        }}
                        className={`w-full px-3 py-2.5 rounded-lg border text-sm font-mono font-medium outline-none tabular-nums ${inputCls}`}
                      />
                    </div>
                    <div>
                      <label htmlFor="quick-new-sgpa" className={`block text-[10px] font-bold uppercase tracking-wider mb-1.5 ${muted}`}>
                        New Semester SGPA
                      </label>
                      <input
                        id="quick-new-sgpa"
                        type="text"
                        inputMode="decimal"
                        placeholder="Enter SGPA (e.g. 8.40)"
                        value={quickUpdate.newSgpa}
                        onChange={(e) => {
                          const s = sanitizeDecimalInput(e.target.value);
                          if (s !== null) setQuickUpdate((p) => ({ ...p, newSgpa: s }));
                        }}
                        className={`w-full px-3 py-2.5 rounded-lg border text-sm font-mono font-medium outline-none tabular-nums ${inputCls}`}
                      />
                    </div>
                    <div>
                      <label htmlFor="quick-new-credits" className={`block text-[10px] font-bold uppercase tracking-wider mb-1.5 ${muted}`}>
                        New Semester Credits
                      </label>
                      <input
                        id="quick-new-credits"
                        type="text"
                        inputMode="decimal"
                        placeholder="Enter credits (e.g. 22)"
                        value={quickUpdate.newCredits}
                        onChange={(e) => {
                          const s = sanitizeDecimalInput(e.target.value);
                          if (s !== null) setQuickUpdate((p) => ({ ...p, newCredits: s }));
                        }}
                        className={`w-full px-3 py-2.5 rounded-lg border text-sm font-mono font-medium outline-none tabular-nums ${inputCls}`}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {semesters.map((sem) => (
                      <div key={sem.id} className={`p-5 rounded-xl border ${cardBg}`}>
                        <div className="flex items-center justify-between gap-2 mb-3.5">
                          <input
                            type="text"
                            value={sem.name}
                            onChange={(e) => updateSemesterField(sem.id, 'name', e.target.value)}
                            aria-label="Semester Name"
                            className="theme-semantic-text w-full border-b border-transparent bg-transparent text-sm font-medium outline-none"
                          />
                          {semesters.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeSemester(sem.id)}
                              aria-label={`Remove ${sem.name}`}
                              className={`p-1 rounded-md shrink-0 transition-colors ${muted}`}
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <div
                          className={`grid gap-3 ${
                            cgpaMethod === 'credit' ? 'grid-cols-2' : 'grid-cols-1'
                          }`}
                        >
                          <div>
                            <label className={`block text-[10px] font-bold uppercase tracking-wider mb-1 ${muted}`}>
                              SGPA
                            </label>
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="Enter SGPA (e.g. 8.25)"
                              value={sem.sgpa}
                              onChange={(e) => updateSemesterField(sem.id, 'sgpa', e.target.value)}
                              className={`w-full px-3 py-2 rounded-lg border text-sm font-mono font-medium outline-none tabular-nums ${inputCls}`}
                            />
                          </div>

                          {cgpaMethod === 'credit' && (
                            <div>
                              <label className={`block text-[10px] font-bold uppercase tracking-wider mb-1 ${muted}`}>
                                Semester Credits
                              </label>
                              <CreditSelect
                                value={sem.offeredCredits}
                                onChange={(val) => updateSemesterField(sem.id, 'offeredCredits', val)}
                                placeholder="Select"
                              />
                            </div>
                          )}
                        </div>

                        {/* Linked Subjects */}
                        {cgpaMethod === 'credit' && (
                          <div className={`mt-3 pt-3 border-t flex items-center justify-between gap-2 ${borderSubtle}`}>
                            {sem.subjects && sem.subjects.length > 0 && (
                              <button
                                type="button"
                                onClick={() => editSemesterSubjects(sem)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold underline underline-offset-4"
                              >
                                <span>Edit Subjects</span>
                                <ArrowUp className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={addSemester}
                      className={`flex-1 py-3 px-4 rounded-xl border text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors ${secondaryBtn}`}
                    >
                      <Plus className="w-4 h-4" />
                      Add semester
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowClearCgpaModal(true)}
                      disabled={!hasCgpaData || isReadingCgpaImages}
                      className="danger-action inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Clear Data
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Right: Sticky CGPA Result Card + CU Eligibility Engine */}
            <div className={`lg:col-span-4 lg:sticky lg:top-24 p-6 rounded-xl border ${elevatedBg}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Activity className="w-4 h-4" />
                  <span>Your CGPA</span>
                </div>
                <span className={`text-[11px] font-medium ${muted}`}>
                  {isCgpaCalculated ? getCuStanding(cgpaStats.cgpa) : 'Not calculated'}
                </span>
              </div>

              {isCgpaCalculated ? (
                <>
                  <ResultRing value={cgpaStats.cgpa} />
                  <div className="text-center text-xs text-[var(--hui-color-foreground-base-secondary)]">
                    Final cumulative grade point average
                  </div>
                </>
              ) : (
                <div className="result-empty">
                  Enter your semester results, then generate to reveal your CGPA
                </div>
              )}
              <div className="mt-4">
                <GlassActionButton
                  size="lg"
                  resetKey={`${cgpaMethod}:${JSON.stringify(
                    cgpaMethod === 'quick' ? quickUpdate : semesters
                  )}`}
                  pendingLabel="Calculating"
                  successLabel="CGPA Generated"
                  onAction={async () => {
                    if (cgpaStats.hasInvalidInput) {
                      showToast(
                        cgpaMethod === 'quick'
                          ? 'Check the quick update values: CGPA and SGPA must be 0–10, and credits must be greater than 0.'
                          : 'Check each entered semester: SGPA must be 0–10, and credit-based rows need positive credits.'
                      );
                      return false;
                    }
                    if (cgpaStats.cgpa === null) {
                      showToast(
                        'Enter valid semester data before generating your CGPA.'
                      );
                      return false;
                    }
                    const calculationSignature = cgpaInputSignature;
                    setGeneratedCgpaSignature(calculationSignature);
                    await new Promise((resolve) => window.setTimeout(resolve, 600));
                    setPdfGateError('');
                    return true;
                  }}
                  onError={(error) => {
                    showToast(
                      error instanceof Error
                        ? `Could not generate CGPA: ${error.message}`
                        : 'Could not generate CGPA. Please try again.'
                    );
                  }}
                >
                  Generate CGPA
                </GlassActionButton>
              </div>
              {pdfGateError === 'cgpa' && (
                <div className="pdf-gate-error mt-3" role="alert" aria-live="assertive">
                  Calculate your CGPA first, then download the CGPA report.
                </div>
              )}
            </div>
          </div>
          {gradeDassAboutPanel}
        </section>
        )}

        {currentPage === 'guide' && (
        <section id="guide" className="mx-auto max-w-4xl space-y-12">
          <div className="text-center">
            <div className="section-eyebrow">Grading reference</div>
            <h1 className="section-title">
              Chandigarh University evaluation guide
            </h1>
            <p className={`mt-2 text-sm ${muted}`}>
              Official credit-based relative grading, assessment splits, and promotion rules.
            </p>
          </div>

          {/* 1. Letter Grades */}
          <div>
            <h3 className={`text-2xl font-bold pb-2.5 border-b ${borderSubtle}`}>
              1. Official CU Letter Grade Scale
            </h3>
            <div className={`mt-4 rounded-xl border overflow-hidden ${borderSubtle}`}>
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className={`border-b ${borderSubtle} ${cardBg}`}>
                    <th className="py-2.5 px-4 font-bold">Grade</th>
                    <th className="py-2.5 px-4 font-bold">Performance</th>
                    <th className="py-2.5 px-4 font-bold text-right">Grade Point</th>
                  </tr>
                </thead>
                <tbody className={`divide-y divide-[var(--hui-color-border-base-primary)]`}>
                  {CU_GRADES.map((g) => (
                    <tr key={g.grade}>
                      <td className="py-2 px-4 font-mono font-bold">{g.grade}</td>
                      <td className={`py-2 px-4 ${muted}`}>{g.performance}</td>
                      <td className="py-2 px-4 font-mono text-right font-semibold">{g.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={`mt-3 text-xs sm:text-sm leading-relaxed ${muted}`}>
              <strong>Summer Semester:</strong>{' '}
              If four or more students opt for a paper, it may be offered in the Summer Semester. A student can register for a maximum of <strong>two Theory</strong> and <strong>one Practical</strong> paper.
            </p>
          </div>

          {/* 2. Assessment Split & Relative Grading */}
          <div>
            <h3 className={`text-2xl font-bold pb-2.5 border-b ${borderSubtle}`}>
              2. Assessment Split &amp; Relative Grading
            </h3>
            <div className={`mt-4 rounded-xl border overflow-hidden ${borderSubtle}`}>
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className={`border-b ${borderSubtle} ${cardBg}`}>
                    <th className="py-2.5 px-4 font-bold">Criteria</th>
                    <th className="py-2.5 px-4 font-bold text-right">Internal</th>
                    <th className="py-2.5 px-4 font-bold text-right">External</th>
                    <th className="py-2.5 px-4 font-bold text-right">Total</th>
                  </tr>
                </thead>
                <tbody className={`divide-y divide-[var(--hui-color-border-base-primary)]`}>
                  <tr>
                    <td className="py-2.5 px-4 font-semibold">Theory</td>
                    <td className="py-2.5 px-4 text-right font-mono">40</td>
                    <td className="py-2.5 px-4 text-right font-mono">60</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold">100</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-semibold">Practical</td>
                    <td className="py-2.5 px-4 text-right font-mono">60</td>
                    <td className="py-2.5 px-4 text-right font-mono">40</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold">100</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className={`mt-3 text-xs sm:text-sm leading-relaxed ${muted}`}>
              <strong>Normal Distribution Rules:</strong>{' '}
              Scoring &lt;35% of the class highest marks results in an <span className="font-mono font-semibold">F</span> grade; scoring &gt;50% of the class highest will not receive an <span className="font-mono font-semibold">F</span> grade; scores between 35% and 50% depend on the subject&apos;s mean and variance.
            </p>
          </div>

          {/* 3. Worked Example & SGPA vs CGPA */}
          <div>
            <h3 className={`text-2xl font-bold pb-2.5 border-b ${borderSubtle}`}>
              3. Worked CGPA Example &amp; SGPA vs CGPA
            </h3>
            <div className={`mt-4 p-4 rounded-xl border font-mono text-xs leading-relaxed ${cardBg}`}>
              Sem 1: 8.00 × 22 = 176.00 | Sem 2: 8.50 × 24 = 204.00 | Sem 3: 8.20 × 23 = 188.60
              <br />
              Total Weighted = 568.60 | Total Credits = 69 | <strong>CGPA = 568.60 ÷ 69 = 8.24</strong>
            </div>

            <div className={`mt-4 rounded-xl border overflow-hidden ${borderSubtle}`}>
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className={`border-b ${borderSubtle} ${cardBg}`}>
                    <th className="py-2.5 px-4 font-bold">Feature</th>
                    <th className="py-2.5 px-4 font-bold">SGPA</th>
                    <th className="py-2.5 px-4 font-bold">CGPA</th>
                  </tr>
                </thead>
                <tbody className={`divide-y divide-[var(--hui-color-border-base-primary)]`}>
                  <tr>
                    <td className="py-2.5 px-4 font-semibold">Full Form</td>
                    <td className={`py-2.5 px-4 ${muted}`}>Semester Grade Point Average</td>
                    <td className={`py-2.5 px-4 ${muted}`}>Cumulative Grade Point Average</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-semibold">Scope</td>
                    <td className={`py-2.5 px-4 ${muted}`}>Single semester</td>
                    <td className={`py-2.5 px-4 ${muted}`}>All completed semesters</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-semibold">Weighting</td>
                    <td className={`py-2.5 px-4 ${muted}`}>Subject credits in that term</td>
                    <td className={`py-2.5 px-4 ${muted}`}>Total credits across all terms</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          {gradeDassAboutPanel}
        </section>
        )}
      </main>

      <footer className="site-credit no-print">
        <p>
          <span className="credit-statement">A little more clarity for every credit</span>
          <span className="credit-divider" aria-hidden="true">—</span>
          <a
            className="credit-author"
            href="https://rajkaran-dev.onrender.com/"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="credit-monogram" aria-hidden="true">RS</span>
            <span>Rajkaran Sharma</span>
          </a>
        </p>
      </footer>

      {/* ====================================================================
          UNDO TOAST NOTIFICATION
         ==================================================================== */}
      {toast && (
        <div className="fixed bottom-16 md:bottom-5 right-4 sm:right-5 z-50 max-w-sm no-print">
          <div
            className={`toast-glass px-4 py-3 rounded-xl border shadow-2xl text-xs font-medium flex items-center gap-3 ${elevatedBg}`}
            role="status"
            aria-live="polite"
          >
            <span>{toast.message}</span>
            {toast.undoAction && (
              <button
                type="button"
                onClick={() => {
                  toast.undoAction();
                  setToast(null);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-bold ${primaryBtn}`}
              >
                <Undo2 className="w-3 h-3" />
                <span>Undo</span>
              </button>
            )}
            <button onClick={() => setToast(null)} className={muted} aria-label="Dismiss">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 2: PASTE CUIMS RESULT (AUTO-FILL PARSER)
         ==================================================================== */}
      {showCuimsModal && (
        <div className="app-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
          <div className={`w-full max-w-2xl rounded-2xl border p-6 shadow-2xl max-h-[90vh] overflow-y-auto ${elevatedBg}`}>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-bold">
                  {cuimsImportTarget === 'cgpa'
                    ? 'Import semester results from CUIMS'
                    : 'Paste CUIMS result table'}
                </h3>
                <p className={`text-xs mt-0.5 ${muted}`}>
                  {cuimsImportTarget === 'cgpa'
                    ? 'Keep semester headings. SGPA can be read from result summaries or calculated from graded subject rows. Credit-weighted CGPA needs credits for every semester.'
                    : 'Copy subject rows directly from your CUIMS result page and paste below.'}
                </p>
              </div>
              <button onClick={closeCuimsModal} className={muted}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={() => {
                  setCuimsRawText(SAMPLE_CUIMS_TEXT);
                  if (isOcrPreview) setIsOcrReviewed(false);
                }}
                className={`text-xs font-semibold underline underline-offset-4 ${muted}`}
              >
                Load sample result
              </button>
            </div>

            <textarea
              rows={5}
              value={cuimsRawText}
              onChange={(e) => {
                setCuimsRawText(e.target.value);
                if (isOcrPreview) setIsOcrReviewed(false);
              }}
              placeholder="e.g. 21CSH-201   Data Structures   4.00   A+"
              className={`w-full p-3 rounded-xl border font-mono text-xs outline-none ${inputCls}`}
            />

            {isOcrPreview && (
              <div className={`mt-3 rounded-xl border p-3 text-xs ${cardBg} ${borderSubtle}`}>
                <p>
                  Image recognition can miss or misread rows. Compare the extracted text and
                  detected subjects, grades, and credits with the original before importing.
                </p>
                {cuimsImportTarget === 'cgpa' &&
                  parsedCuimsSemesterPreview.some((semester) => semester.subjects?.length > 0) && (
                    <div className="mt-3 space-y-3">
                      {parsedCuimsSemesterPreview.map(
                        (semester) =>
                          semester.subjects?.length > 0 && (
                            <div key={semester.id}>
                              <p className="mb-1 font-semibold">{semester.name} detected subjects</p>
                              <ul className="space-y-1">
                                {semester.subjects.map((subject) => (
                                  <li
                                    key={subject.id}
                                    className="flex flex-wrap justify-between gap-x-3"
                                  >
                                    <span>{subject.name}</span>
                                    <span className="font-mono">
                                      {subject.credits || '--'} credits · {subject.grade}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )
                      )}
                    </div>
                  )}
                <label className="mt-3 flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={isOcrReviewed}
                    onChange={(event) => setIsOcrReviewed(event.target.checked)}
                    className="accent-check mt-0.5"
                  />
                  <span>I checked the detected result details against the image</span>
                </label>
              </div>
            )}

            {/* Live Preview Table */}
            <div className="mt-4">
              <div className={`text-[10px] font-bold uppercase tracking-wider mb-2 ${muted}`}>
                {cuimsImportTarget === 'cgpa'
                  ? `Detected semesters (${parsedCuimsSemesterPreview.length})`
                  : `Detected subjects (${parsedCuimsPreview.length})`}
              </div>
              {cuimsImportTarget === 'cgpa' ? (
                parsedCuimsSemesterPreview.length === 0 ? (
                  <div className={`p-4 rounded-xl border text-xs text-center ${cardBg} ${muted}`}>
                    Include a semester heading and either subject rows with credits and grades, or semester SGPA and total credits.
                  </div>
                ) : (
                  <div className={`rounded-xl border overflow-hidden ${borderSubtle}`}>
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className={`border-b ${borderSubtle} ${cardBg}`}>
                          <th className="py-2 px-3 font-semibold">Semester</th>
                          <th className="py-2 px-3 font-semibold text-right">SGPA</th>
                          <th className="py-2 px-3 font-semibold text-right">Credits</th>
                          <th className="py-2 px-3 font-semibold text-right">Subjects</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--hui-color-border-base-primary)]">
                        {parsedCuimsSemesterPreview.map((semester) => (
                          <tr key={semester.id}>
                            <td className="py-2 px-3 font-medium">{semester.name}</td>
                            <td className="py-2 px-3 font-mono text-right">{semester.sgpa}</td>
                            <td className="py-2 px-3 font-mono text-right">{semester.offeredCredits || '--'}</td>
                            <td className="py-2 px-3 font-mono text-right">{semester.subjects?.length ?? 0}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : parsedCuimsPreview.length === 0 ? (
                <div className={`p-4 rounded-xl border text-xs text-center ${cardBg} ${muted}`}>
                  Paste result lines containing subject name, credits (e.g. 4.00), and letter grade (A+ to I).
                </div>
              ) : (
                <div className={`rounded-xl border overflow-hidden ${borderSubtle}`}>
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className={`border-b ${borderSubtle} ${cardBg}`}>
                        <th className="py-2 px-3 font-bold">Subject</th>
                        <th className="py-2 px-3 font-bold text-right">Credits</th>
                        <th className="py-2 px-3 font-bold text-right">Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--hui-color-border-base-primary)]">
                      {parsedCuimsPreview.map((row) => (
                        <tr key={row.id}>
                          <td className="py-2 px-3 font-medium">{row.name}</td>
                          <td className="py-2 px-3 font-mono text-right">{row.credits}</td>
                          <td className="py-2 px-3 font-mono font-bold text-right">{row.grade}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeCuimsModal}
                className={`px-4 py-2 rounded-lg border text-xs font-semibold ${secondaryBtn}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  (cuimsImportTarget === 'cgpa'
                    ? parsedCuimsSemesterPreview.length === 0
                    : parsedCuimsPreview.length === 0) ||
                  (isOcrPreview && !isOcrReviewed)
                }
                onClick={importCuimsResults}
                className={`px-4 py-2 rounded-lg text-xs font-bold disabled:opacity-40 ${primaryBtn}`}
              >
                {cuimsImportTarget === 'cgpa'
                  ? `Import ${parsedCuimsSemesterPreview.length} semesters`
                  : `Import ${parsedCuimsPreview.length} subjects`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 3: RESET ALL CONFIRMATION
         ==================================================================== */}
      {showResetModal && (
        <div className="app-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
          <div className={`w-full max-w-sm rounded-2xl border p-6 shadow-2xl ${elevatedBg}`}>
            <h3 className="text-base font-bold">Reset All Saved Data?</h3>
            <p className={`text-xs leading-relaxed mt-2 mb-5 ${muted}`}>
              This will clear all saved SGPA subjects and CGPA semesters from this browser. Consider exporting a JSON backup first.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className={`px-4 py-2 rounded-lg border text-xs font-semibold ${secondaryBtn}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmResetAll}
                className={`px-4 py-2 rounded-lg text-xs font-bold ${primaryBtn}`}
              >
                Clear &amp; Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {showClearCgpaModal && (
        <div className="app-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
          <div className={`w-full max-w-sm rounded-2xl border p-6 shadow-2xl ${elevatedBg}`}>
            <h3 className="text-base font-bold">Clear CGPA Data?</h3>
            <p className={`text-xs leading-relaxed mt-2 mb-5 ${muted}`}>
              This removes CGPA semester entries, quick-update values, and uploaded result images. SGPA data and student PDF details will stay.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowClearCgpaModal(false)}
                className={`px-4 py-2 rounded-lg border text-xs font-semibold ${secondaryBtn}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={clearCgpaData}
                className="danger-action px-4 py-2 rounded-lg border text-xs font-semibold transition-colors"
              >
                Clear Data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 4: PRINTABLE / PDF TRANSCRIPT SUMMARY
         ==================================================================== */}
      {showPrintModal && (
        <div className="app-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className={`w-full max-w-2xl rounded-2xl border p-6 shadow-2xl max-h-[90vh] overflow-y-auto ${elevatedBg}`}>
            <div className="flex items-center justify-between mb-4 no-print">
              <div>
                <h3 className="text-base font-semibold">
                  Create {pdfReportType.toUpperCase()} result report
                </h3>
                <p className={`mt-1 text-xs ${muted}`}>
                  Enter your student details before downloading or printing
                </p>
              </div>
              <button onClick={() => setShowPrintModal(false)} className={muted}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5 no-print">
              <input
                type="text"
                placeholder="Student name (required)"
                aria-label="Student name (required)"
                required
                value={studentMeta.name}
                onChange={(e) => {
                  setStudentMeta((p) => ({ ...p, name: e.target.value }));
                  setPdfDetailsError('');
                }}
                className={`px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
              />
              <input
                type="text"
                placeholder="University UID (required)"
                aria-label="University UID (required)"
                required
                value={studentMeta.uid}
                onChange={(e) => {
                  setStudentMeta((p) => ({ ...p, uid: e.target.value }));
                  setPdfDetailsError('');
                }}
                className={`px-3 py-2 rounded-lg border text-xs font-mono outline-none ${inputCls}`}
              />
            </div>
            {pdfDetailsError && (
              <p className="pdf-gate-error mb-4 no-print" role="alert" aria-live="assertive">
                {pdfDetailsError}
              </p>
            )}

            {/* Printable Area */}
            <div
              id="cu-printable-transcript"
              className="transcript-sheet space-y-3 rounded-lg border border-[var(--hui-color-border-base-primary)] p-4 sm:p-6"
              data-theme="light"
              data-accent-color="red"
              data-gray-color="gray"
            >
              <div className="flex items-center justify-between border-b border-[var(--hui-color-border-base-secondary)] pb-3">
                <div className="flex items-center gap-3">
                  <img src="/gradedass.svg" alt="GradeDass" className="h-10 w-10" />
                  <div>
                    <h2 className="text-lg font-semibold leading-tight">GradeDass</h2>
                    <p className="transcript-meta text-[10px] font-medium">
                      {pdfReportType.toUpperCase()} result summary
                    </p>
                  </div>
                </div>
                <div className="transcript-meta text-right font-mono text-xs">
                  {printDate}
                </div>
              </div>

              <div className="py-1 text-center">
                <h3 className="text-sm font-semibold">Chandigarh University</h3>
                <p className="transcript-meta text-[10px]">
                  {pdfReportType.toUpperCase()} result
                </p>
              </div>

              <div>
                <div data-section className="px-2 py-1 text-center text-xs font-semibold">Personal details</div>
                <table className="w-full border-collapse text-left text-xs">
                  <tbody>
                    <tr>
                      <th className="w-1/3 px-2 py-1.5 font-semibold">Name</th>
                      <td className="px-2 py-1.5">{studentMeta.name.trim() || 'Not provided'}</td>
                    </tr>
                    <tr>
                      <th className="px-2 py-1.5 font-semibold">University UID</th>
                      <td className="px-2 py-1.5">{studentMeta.uid.trim() || 'Not provided'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {pdfReportType === 'sgpa' ? (
                <div>
                  <div data-section className="px-2 py-1 text-center text-xs font-semibold">Marks details</div>
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead>
                      <tr data-section>
                        <th className="px-2 py-1.5 font-semibold">Subject</th>
                        <th className="px-2 py-1.5 text-center font-semibold">Credits</th>
                        <th className="px-2 py-1.5 text-center font-semibold">Grade</th>
                        <th className="px-2 py-1.5 text-center font-semibold">Grade points</th>
                        <th className="px-2 py-1.5 text-center font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subjects
                        .filter((subject) =>
                          String(subject.name ?? '').trim() ||
                          String(subject.credits ?? '').trim() ||
                          String(subject.grade ?? '').trim()
                        )
                        .map((subject, index) => (
                          <tr key={subject.id}>
                            <td className="px-2 py-1.5">{subject.name.trim() || `Subject ${index + 1}`}</td>
                            <td className="px-2 py-1.5 text-center font-mono">{subject.credits || '--'}</td>
                            <td className="px-2 py-1.5 text-center font-mono font-semibold">{subject.grade || '--'}</td>
                            <td className="px-2 py-1.5 text-center font-mono">
                              {subject.grade ? GRADE_POINT_MAP[subject.grade] ?? 0 : '--'}
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              {!subject.grade
                                ? 'Pending'
                                : PASSING_GRADES.includes(subject.grade)
                                  ? 'Pass'
                                  : 'Review'}
                            </td>
                          </tr>
                        ))}
                      {!subjects.some((subject) =>
                        String(subject.name ?? '').trim() ||
                        String(subject.credits ?? '').trim() ||
                        String(subject.grade ?? '').trim()
                      ) && (
                        <tr>
                          <td colSpan="5" className="px-2 py-2 text-center transcript-meta">
                            No subjects entered
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div>
                  <div data-section className="px-2 py-1 text-center text-xs font-semibold">Semester results</div>
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead>
                      <tr data-section>
                        <th className="px-2 py-1.5 font-semibold">Semester</th>
                        <th className="px-2 py-1.5 text-right font-semibold">SGPA</th>
                        <th className="px-2 py-1.5 text-right font-semibold">Credits</th>
                        <th className="px-2 py-1.5 text-right font-semibold">Standing</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cgpaReportSemesters.map((semester) => (
                        <tr key={semester.id}>
                          <td className="px-2 py-1.5">{semester.name || 'Semester'}</td>
                          <td className="px-2 py-1.5 text-right font-mono">{Number(semester.sgpa).toFixed(2)}</td>
                          <td className="px-2 py-1.5 text-right font-mono">{semester.offeredCredits || '--'}</td>
                          <td className="px-2 py-1.5 text-right">{getCuStanding(Number(semester.sgpa))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {cgpaReportSubjects.length > 0 && (
                    <div className="mt-3">
                      <div data-section className="px-2 py-1 text-center text-xs font-semibold">Subject details</div>
                      <table className="w-full border-collapse text-left text-[10px] sm:text-[11px]">
                        <thead>
                          <tr data-section>
                            <th className="px-1.5 py-1.5 font-semibold">Semester</th>
                            <th className="px-1.5 py-1.5 font-semibold">Subject</th>
                            <th className="px-1.5 py-1.5 text-center font-semibold">Credits</th>
                            <th className="px-1.5 py-1.5 text-center font-semibold">Grade</th>
                            <th className="px-1.5 py-1.5 text-center font-semibold">Points</th>
                            <th className="px-1.5 py-1.5 text-center font-semibold">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {cgpaReportSubjects.map((subject) => (
                            <tr
                              key={`${subject.semesterId}-${subject.id}`}
                              className=""
                            >
                              <td className="px-1.5 py-1.5">{subject.semesterName}</td>
                              <td className="px-1.5 py-1.5">{subject.name || 'Subject'}</td>
                              <td className="px-1.5 py-1.5 text-center font-mono">{subject.credits || '--'}</td>
                              <td className="px-1.5 py-1.5 text-center font-mono font-semibold">{subject.grade || '--'}</td>
                              <td className="px-1.5 py-1.5 text-center font-mono">
                                {subject.grade ? GRADE_POINT_MAP[subject.grade] ?? 0 : '--'}
                              </td>
                              <td className="px-1.5 py-1.5 text-center">
                                {!subject.grade
                                  ? 'Pending'
                                  : PASSING_GRADES.includes(subject.grade)
                                    ? 'Pass'
                                    : 'Review'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              <div>
                <div data-section className="px-2 py-1 text-center text-xs font-semibold">Final result</div>
                <div className="grid grid-cols-2 text-xs">
                  {(pdfReportType === 'sgpa'
                    ? [
                        ['Current SGPA', sgpaStats.actualSgpa.toFixed(2)],
                        ['Credits attempted', formatNum(sgpaStats.offeredCredits)],
                        ['Credits earned', formatNum(sgpaStats.earnedCredits)],
                        ['Standing', getCuStanding(sgpaStats.actualSgpa)],
                      ]
                    : [
                        ['Cumulative CGPA', cgpaStats.cgpa.toFixed(2)],
                        ['Semesters included', String(cgpaStats.count)],
                        ['Credits attempted', cgpaMethod === 'average' ? '--' : formatNum(cgpaStats.offeredCredits)],
                        ['Standing', getCuStanding(cgpaStats.cgpa)],
                      ]
                  ).map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between border-b border-r border-[var(--hui-color-border-base-primary)] px-2 py-2 last:border-r-0">
                      <span className="transcript-meta">{label}</span>
                      <strong className="font-semibold">{value}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className={`px-4 py-2 rounded-lg border text-xs font-semibold ${secondaryBtn}`}
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  if (validatePdfDetails()) window.print();
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold ${primaryBtn}`}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Save as PDF</span>
              </button>
              <button
                type="button"
                onClick={() => void generateReportPdf(pdfReportType)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold ${primaryBtn}`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download {pdfReportType.toUpperCase()} PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}