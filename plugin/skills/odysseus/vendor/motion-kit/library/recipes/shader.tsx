// Shader: a full-frame GLSL fragment shader with the frame as its clock. Silk, caustics, marbled ink, cloud and molten
// metal are hard to build from meshes and cheap here, and the picture stays a pure function of the frame.
//
// <Shader frag={src} uniforms={{ uInk: [0.1, 0.1, 0.12], uDrops: flatList }} scale={0.5} />
// The source is a GLSL ES 3.0 body with a `void main()` that writes `outColor`. Declared for you: `uRes` (canvas
// pixels), `uFrame` (the frame; may be fractional), and one uniform per entry: a number is a float, an array of 2 to 4
// numbers a vec2 to vec4, a longer array a vec4 array (its length a multiple of 4). Prepend `GLSL` for noise, fbm,
// rotation, tone mapping and grain. gl_FragCoord has its origin at the bottom left.
// A compile or link error throws with the GLSL log, so a broken shader never renders as a blank frame.
// `scale` below 1 renders fewer pixels and stretches them (soft subjects such as cloud and smoke); `alpha` makes the
// canvas transparent, and the shader must then write premultiplied colour.
// Use one Shader per style: Remotion renders several tabs at once and every canvas holds its own WebGL context.
// <Finish /> adds film grain and a vignette over SVG and DOM styles (shader styles add grain in GLSL).
import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';

export type Uniforms = Record<string, number | number[]>;

const decl = (name: string, v: number | number[]) =>
  typeof v === 'number' ? `uniform float ${name};` : v.length <= 4 ? `uniform vec${v.length} ${name};` : `uniform vec4 ${name}[${v.length / 4}];`;

const VERT = '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0.0,1.0);}';

type State = { gl: WebGL2RenderingContext; prog: WebGLProgram; key: string; locs: Record<string, WebGLUniformLocation | null> };

export const Shader = ({ frag, uniforms = {}, scale = 1, alpha = false, style }: { frag: string; uniforms?: Uniforms; scale?: number; alpha?: boolean; style?: CSSProperties }) => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  const w = Math.round(W * scale); const h = Math.round(H * scale);
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef<State | null>(null);
  const key = `${frag}|${Object.entries(uniforms).map(([k, v]) => `${k}:${typeof v === 'number' ? 1 : v.length}`).join(',')}`;
  useLayoutEffect(() => {
    let s = state.current;
    if (!s || s.key !== key) {
      const gl = s?.gl ?? canvas.current?.getContext('webgl2', { preserveDrawingBuffer: true, premultipliedAlpha: true, alpha, antialias: false });
      if (!gl) throw new Error('Shader: WebGL2 is not available; render with --gl=angle-egl (or the backend that works here)');
      const compile = (type: number, text: string) => {
        const o = gl.createShader(type) as WebGLShader; gl.shaderSource(o, text); gl.compileShader(o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(`Shader: compile failed\n${gl.getShaderInfoLog(o)}`);
        return o;
      };
      const head = `#version 300 es\nprecision highp float;\nuniform vec2 uRes;\nuniform float uFrame;\nout vec4 outColor;\n${Object.entries(uniforms).map(([k, v]) => decl(k, v)).join('\n')}\n`;
      const prog = gl.createProgram() as WebGLProgram;
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, head + frag));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`Shader: link failed\n${gl.getProgramInfoLog(prog)}`);
      const locs = Object.fromEntries(['uRes', 'uFrame', ...Object.keys(uniforms)].map((k) => [k, gl.getUniformLocation(prog, k)]));
      s = { gl, prog, key, locs }; state.current = s;
    }
    const { gl, prog, locs } = s;
    gl.viewport(0, 0, w, h); gl.useProgram(prog);
    gl.uniform2f(locs.uRes, w, h); gl.uniform1f(locs.uFrame, f);
    for (const [k, v] of Object.entries(uniforms)) {
      const l = locs[k]; if (!l) continue; // the compiler drops unused uniforms
      if (typeof v === 'number') gl.uniform1f(l, v);
      else if (v.length === 2) gl.uniform2fv(l, v);
      else if (v.length === 3) gl.uniform3fv(l, v);
      else gl.uniform4fv(l, v);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.finish();
  });
  return <canvas ref={canvas} width={w} height={h} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', ...style }} />;
};

/** Colour as a vec3 uniform: hex('#e8dcc4') -> [0.91, 0.86, 0.77] (sRGB, 0 to 1). */
export const hex = (c: string): [number, number, number] => [0, 2, 4].map((i) => parseInt(c.replace('#', '').slice(i, i + 2), 16) / 255) as [number, number, number];

/** Helpers to prepend to a fragment body. Colours in and out are sRGB unless a function says linear. */
export const GLSL = /* glsl */ `
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float hash13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),u.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),u.x),u.y);}
float noise3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x),mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x),mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
float fbm3(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*noise3(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec3 toLinear(vec3 c){return pow(c,vec3(2.2));}
vec3 toSRGB(vec3 c){return pow(clamp(c,0.,1.),vec3(1./2.2));}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
float grain(vec2 px,float frame){return hash12(px+fract(frame*.6180339)*vec2(113.1,71.7))-.5;}
float vignette(vec2 uv,float k){vec2 d=uv-.5;return 1.-k*dot(d,d)*2.2;}
`;

/** Film grain (overlay) and a vignette (multiply) over SVG and DOM styles. Seeded by the frame, so it is repeatable. */
export const Finish = ({ grain = 0.06, vignette = 0.35, tint = '#1b1612' }: { grain?: number; vignette?: number; tint?: string }) => {
  const f = useCurrentFrame();
  const id = `finish-${f}`;
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse 75% 70% at 50% 48%, transparent 45%, ${tint} 140%)`, opacity: vignette, mixBlendMode: 'multiply', pointerEvents: 'none' }} />
      <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, mixBlendMode: 'overlay', opacity: grain * 6, pointerEvents: 'none' }}>
        <filter id={id}><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={f % 997} /><feColorMatrix type="saturate" values="0" /></filter>
        <rect width="100%" height="100%" filter={`url(#${id})`} />
      </svg>
    </>
  );
};
