import { useEffect, useRef, useMemo, useCallback } from 'react';
import {
  WebGLRenderer,
  Scene,
  OrthographicCamera,
  PlaneGeometry,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
  Color,
} from 'three';
import './SilkWaves.css';

const fullscreenVertexShader = `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const silkFragmentShader = `
precision highp float;

uniform float uTime;
uniform vec2 uResolution;
uniform vec3 uShadowColor;
uniform vec3 uRedColor;
uniform vec3 uHighlightColor;
uniform vec3 uAmbientColor;
uniform float uSpeed;
uniform float uScale;
uniform float uIntensity;

void getFoldProfile(vec2 p, float t, out float hTotal, out float sharpRidge, out float fold1, out float fold2, out float fold3) {
  float cosA = 0.7431;
  float sinA = -0.6691;
  vec2 rotP = vec2(p.x * cosA - p.y * sinA, p.x * sinA + p.y * cosA);
  float u = rotP.x;
  float v = rotP.y;

  float flowTime = t * 0.40;
  float waveU = u - flowTime * 0.24;
  float waveV = v;

  float dU = sin(waveV * 2.6 + flowTime * 0.75) * 0.09 + cos(waveU * 1.8 - flowTime * 0.5) * 0.05;
  float dV = cos(waveU * 2.2 - flowTime * 0.65) * 0.08 + sin(waveV * 3.1 + flowTime * 0.85) * 0.04;

  float uW = waveU + dU;
  float vW = waveV + dV;
  float arch = -0.16 * uW * uW + 0.07 * uW;
  float fCoord = vW - arch;

  float dist1 = fCoord - 0.52;
  fold1 = exp(-dist1 * dist1 * 14.0) * 0.88;

  float dist2 = fCoord - 0.16;
  float flank = (dist2 > 0.0) ? exp(-dist2 * 7.5) : exp(dist2 * 11.5);
  float plumeFade = smoothstep(-1.2, -0.3, uW) * smoothstep(1.3, 0.4, uW);
  fold2 = flank * (1.10 + 0.30 * plumeFade);
  sharpRidge = exp(-abs(dist2) * 55.0) * plumeFade;

  float dist3 = fCoord - (-0.18);
  fold3 = exp(-pow(abs(dist3), 1.4) * 16.0) * 0.95;

  hTotal = fold1 + fold2 + fold3;
  float micro = sin(uW * 8.5 + vW * 4.2 + flowTime * 1.5) * 0.02 * clamp(hTotal, 0.0, 1.0);
  hTotal += micro;
}

float getSilkHeight(vec2 p, float t) {
  float h, sr, f1, f2, f3;
  getFoldProfile(p, t, h, sr, f1, f2, f3);
  return h;
}

vec3 getSilkNormal(vec2 p, float t) {
  float eps = 0.006;
  float hC = getSilkHeight(p, t);
  float hR = getSilkHeight(p + vec2(eps, 0.0), t);
  float hU = getSilkHeight(p + vec2(0.0, eps), t);
  vec2 grad = vec2(hR - hC, hU - hC) / eps;
  return normalize(vec3(-grad * 1.25, 1.0));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution.xy;
  float aspect = uResolution.x / uResolution.y;
  vec2 p = (uv - vec2(0.50, 0.50)) * vec2(aspect, 1.0) * (1.28 * uScale);

  float t = uTime * uSpeed * 0.75;
  float h, sharpRidge, fold1, fold2, fold3;
  getFoldProfile(p, t, h, sharpRidge, fold1, fold2, fold3);
  vec3 norm = getSilkNormal(p, t);

  vec3 lightDir = normalize(vec3(-0.70, 0.65, 0.60));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 halfVec = normalize(lightDir + viewDir);

  float cosA = 0.7431;
  float sinA = -0.6691;
  vec3 tangent = normalize(vec3(cosA, sinA, 0.15));
  float dotTH = dot(tangent, halfVec);
  float aniso = sqrt(max(0.0, 1.0 - dotTH * dotTH));
  float anisoSpec = pow(aniso, 16.0);

  float diff = max(dot(norm, lightDir), 0.0);
  float blinnSpec = pow(max(dot(norm, halfVec), 0.0), 20.0);
  float fresnel = pow(1.0 - max(dot(norm, viewDir), 0.0), 2.2);

  vec3 col = uShadowColor;

  float leftInfluence = smoothstep(0.78, 0.05, uv.x);
  float bottomInfluence = smoothstep(0.72, 0.0, 1.0 - uv.y);
  vec3 ambientWash = mix(uRedColor * 0.70, uAmbientColor, bottomInfluence);
  col += ambientWash * leftInfluence * 0.75;

  vec3 fold1Color = mix(uRedColor, uAmbientColor, bottomInfluence * 0.85 + 0.15);
  col = mix(col, fold1Color, fold1 * (diff * 0.40 + 0.60));

  vec3 fold2Lit = mix(uRedColor, uHighlightColor, diff * 0.60 + 0.40);
  col = mix(col, uShadowColor * 1.18, smoothstep(0.08, 0.35, fold2) * (1.0 - diff * 0.85));
  col = mix(col, fold2Lit, smoothstep(0.20, 0.95, fold2) * (diff * 0.70 + 0.40));

  vec3 fold3Color = mix(uShadowColor, uHighlightColor, diff * 0.75 + 0.25);
  col = mix(col, fold3Color, fold3 * (diff * 0.70 + 0.30));

  float sheenIntensity = anisoSpec * 0.80 + blinnSpec * 0.50 + fresnel * 0.30;
  col = mix(col, uHighlightColor, clamp(sheenIntensity * pow(h, 1.3) * 0.85, 0.0, 1.0));

  float razorLine = sharpRidge * (blinnSpec * 0.75 + anisoSpec * 0.60 + 0.55);
  col += uHighlightColor * clamp(razorLine * 1.35, 0.0, 1.0);

  float darkCorner = smoothstep(0.25, 1.05, length(uv - vec2(0.95, 0.10)));
  col *= mix(0.25, 1.0, 1.0 - darkCorner * 0.85);
  col = vec3(1.0) - exp(-col * (1.35 * uIntensity));

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function hexToVector3(hex) {
  const c = new Color(hex);
  return new Vector3(c.r, c.g, c.b);
}

export default function SilkWaves({
  speed = 0.45,
  scale = 1,
  intensity = 1,
  shadowColor = '#080314',
  redColor = '#f21b24',
  highlightColor = '#ffd3d5',
  ambientColor = '#8e1119',
  className = '',
  style = {},
}) {
  const containerRef = useRef(null);
  const rendererRef = useRef(null);
  const materialRef = useRef(null);
  const animationRef = useRef(0);
  const isVisibleRef = useRef(true);
  const shadowVec = useMemo(() => hexToVector3(shadowColor), [shadowColor]);
  const redVec = useMemo(() => hexToVector3(redColor), [redColor]);
  const highlightVec = useMemo(() => hexToVector3(highlightColor), [highlightColor]);
  const ambientVec = useMemo(() => hexToVector3(ambientColor), [ambientColor]);
  const settingsRef = useRef({
    speed,
    scale,
    intensity,
    shadowVec,
    redVec,
    highlightVec,
    ambientVec,
  });

  const handleResize = useCallback(() => {
    const container = containerRef.current;
    const renderer = rendererRef.current;
    const material = materialRef.current;
    if (!container || !renderer || !material) return;

    const width = container.offsetWidth;
    const height = container.offsetHeight;
    if (!width || !height) return;

    const pixelRatio = Math.min(
      window.devicePixelRatio,
      window.innerWidth < 768 ? 1 : 1.5,
    );
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    material.uniforms.uResolution.value.set(width * pixelRatio, height * pixelRatio);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(([entry]) => {
      isVisibleRef.current = entry.isIntersecting;
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const settings = settingsRef.current;
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const scene = new Scene();
    const geometry = new PlaneGeometry(2, 2);
    let renderer;
    try {
      renderer = new WebGLRenderer({
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance',
        stencil: false,
        depth: false,
      });
    } catch (error) {
      geometry.dispose();
      container.classList.add('is-static');
      console.warn('Silk background unavailable; using the static page background.', error);
      return () => container.classList.remove('is-static');
    }

    const pixelRatio = Math.min(window.devicePixelRatio, window.innerWidth < 768 ? 1 : 1.5);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(container.offsetWidth, container.offsetHeight);
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const material = new ShaderMaterial({
      vertexShader: fullscreenVertexShader,
      fragmentShader: silkFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uResolution: {
          value: new Vector2(
            container.offsetWidth * pixelRatio,
            container.offsetHeight * pixelRatio,
          ),
        },
        uShadowColor: { value: settings.shadowVec.clone() },
        uRedColor: { value: settings.redVec.clone() },
        uHighlightColor: { value: settings.highlightVec.clone() },
        uAmbientColor: { value: settings.ambientVec.clone() },
        uSpeed: { value: settings.speed },
        uScale: { value: settings.scale },
        uIntensity: { value: settings.intensity },
      },
    });
    materialRef.current = material;
    scene.add(new Mesh(geometry, material));

    window.addEventListener('resize', handleResize);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const startTime = performance.now();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let lastRenderTime = 0;
    const animate = (time) => {
      if (!isVisibleRef.current || document.visibilityState === 'hidden') {
        animationRef.current = requestAnimationFrame(animate);
        return;
      }
      if (reducedMotion.matches && lastRenderTime > 0) {
        animationRef.current = 0;
        return;
      }
      if (!reducedMotion.matches && time - lastRenderTime < 1000 / 30) {
        animationRef.current = requestAnimationFrame(animate);
        return;
      }
      if (!reducedMotion.matches) {
        material.uniforms.uTime.value = (time - startTime) * 0.001;
      }
      renderer.render(scene, camera);
      lastRenderTime = time;
      if (!reducedMotion.matches) {
        animationRef.current = requestAnimationFrame(animate);
      } else {
        animationRef.current = 0;
      }
    };
    const handleMotionChange = () => {
      if (reducedMotion.matches) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = requestAnimationFrame(animate);
      } else if (!animationRef.current) {
        lastRenderTime = 0;
        animationRef.current = requestAnimationFrame(animate);
      }
    };
    reducedMotion.addEventListener('change', handleMotionChange);
    animationRef.current = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animationRef.current);
      reducedMotion.removeEventListener('change', handleMotionChange);
      window.removeEventListener('resize', handleResize);
      resizeObserver.disconnect();
      geometry.dispose();
      material.dispose();
      if (container.contains(renderer.domElement)) container.removeChild(renderer.domElement);
      renderer.dispose();
      renderer.forceContextLoss();
      rendererRef.current = null;
      materialRef.current = null;
    };
  }, [handleResize]);

  useEffect(() => {
    const material = materialRef.current;
    if (!material) return;
    material.uniforms.uSpeed.value = speed;
    material.uniforms.uScale.value = scale;
    material.uniforms.uIntensity.value = intensity;
    material.uniforms.uShadowColor.value.copy(shadowVec);
    material.uniforms.uRedColor.value.copy(redVec);
    material.uniforms.uHighlightColor.value.copy(highlightVec);
    material.uniforms.uAmbientColor.value.copy(ambientVec);
  }, [speed, scale, intensity, shadowVec, redVec, highlightVec, ambientVec]);

  return (
    <div
      ref={containerRef}
      className={`silk-waves-container ${className}`}
      style={style}
      aria-hidden="true"
    />
  );
}
