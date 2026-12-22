// Thin helpers over WebGL2: programs with settable uniforms, textures, targets.

export function program(gl, vs, fs, defines = "") {
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, `#version 300 es\n${defines}\n${src}`); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) { const log = gl.getShaderInfoLog(s), n = Number(/ERROR: \d+:(\d+)/.exec(log)?.[1] ?? 0); throw new Error(`Shader: ${log}\n${`#version 300 es\n${defines}\n${src}`.split("\n").slice(Math.max(0, n - 2), n + 1).join("\n")}`); } return s; };
  const p = gl.createProgram(); gl.attachShader(p, make(gl.VERTEX_SHADER, vs)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Program: ${gl.getProgramInfoLog(p)}`);
  const uni = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) ?? 0; let unit = 0;
  for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i), name = u.name.replace("[0]", ""); uni[name] = { loc: gl.getUniformLocation(p, u.name), type: u.type, size: u.size, unit: [gl.SAMPLER_2D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_SHADOW].includes(u.type) ? unit++ : -1 }; }
  const set = (values) => {
    for (const k in values) {
      const u = uni[k], v = values[k]; if (!u) continue;
      switch (u.type) {
        case gl.FLOAT: u.size > 1 ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(u.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
        default: gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(u.type === gl.SAMPLER_2D_ARRAY ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, v); gl.uniform1i(u.loc, u.unit);
      }
    }
  };
  return { id: p, use(values) { gl.useProgram(p); if (values) set(values); return this; }, set };
}
export function texture(gl, w, h, { format = "rgba8", data = null, filter = gl.NEAREST, wrap = gl.CLAMP_TO_EDGE } = {}) {
  const t = gl.createTexture(), F = { rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], depth: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT] }[format];
  gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, F[0], w, h, 0, F[1], F[2], data);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return t;
}
export function target(gl, colors, depth) {
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  colors.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
  if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.drawBuffers(colors.length ? colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]); if (!colors.length) gl.readBuffer(gl.NONE);
  return f;
}
