// The picture is made in four steps, all at art resolution (about 640 x 360):
//   1. shadow   what the sun sees (depth only)
//   2. surface  every solid thing: its colour (with pixel patterns painted by material), its normal, its depth
//   3. light    sun, moon, sky, shadows, up to 40 lamps, outlines, water with reflections, the clouds below the island
//   4. effects  pixelfx pictures, drawn over the lit scene where nothing nearer hides them
// and then one step that scales it up with whole pixels, weather and a touch of grading.

const COMMON = `precision highp float; precision highp int;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float h31(vec3 p){ return h21(p.xy+p.z*vec2(17.13,9.71)); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.55+vn(p*2.03+7.1)*.29+vn(p*4.1+3.7)*.16; }
`;
const SWAY = `
uniform float u_time, u_wind, u_crop;
vec3 sway(vec3 w, float y, int mat, vec2 base){
  if(mat==6||mat==24||mat==16||mat==17){ float a=sin(u_time*1.7+base.x*.9+base.y*.6)+.5*sin(u_time*3.9+base.x*2.1); float k=(mat==6?.035:.09)*u_wind*max(y,0.); w.x+=a*k; w.z+=a*k*.6; }
  if(mat==10){ w.x+=sin(u_time*3.+w.y*5.+w.z*3.)*.03*u_wind; w.z+=cos(u_time*2.6+w.y*4.+w.x*3.)*.03*u_wind; }
  return w; }`;

/** Solid things. STATIC: models placed by position, turn and scale. PART: shapes placed by a full matrix (actors). */
export const SURFACE_VS = `${COMMON}
layout(location=0) in vec3 a_pos; layout(location=1) in vec4 a_col; layout(location=2) in vec4 a_nor;
uniform mat4 u_vp;
${SWAY}
#ifdef STATIC
layout(location=3) in vec4 i_at; layout(location=4) in vec4 i_state; layout(location=5) in vec4 i_tint;
#else
layout(location=3) in vec4 i_m0; layout(location=4) in vec4 i_m1; layout(location=5) in vec4 i_m2; layout(location=6) in vec4 i_col; layout(location=7) in vec4 i_misc;
#endif
out vec3 v_w, v_l, v_n, v_ln; out vec4 v_c; out vec4 v_state; flat out int v_mat; out float v_glow;
void main(){
#ifdef STATIC
  int mat=int(a_col.a*255.+.5); float c=cos(i_at.w), s=sin(i_at.w); vec3 p=a_pos*i_state.x;
  if(mat==16) p.y*=u_crop;
  vec3 w=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c)+i_at.xyz, n=a_nor.xyz; w=sway(w,p.y,mat,i_at.xz);
  v_l=a_pos; v_ln=n; v_n=vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c); v_c=vec4(a_col.rgb,1.); v_state=vec4(i_state.yzw,i_tint.a); v_c.rgb*=i_tint.rgb; v_glow=a_nor.a;
#else
  int mat=int(i_col.a*255.+.5); vec4 p=vec4(a_pos,1.); vec3 w=vec3(dot(i_m0,p),dot(i_m1,p),dot(i_m2,p));
  vec3 sx=vec3(i_m0.x,i_m1.x,i_m2.x), sy=vec3(i_m0.y,i_m1.y,i_m2.y), sz=vec3(i_m0.z,i_m1.z,i_m2.z); vec3 L=vec3(length(sx),length(sy),length(sz));
  v_l=a_pos*L; v_ln=a_nor.xyz; v_n=normalize(sx/L.x/L.x*a_nor.x+sy/L.y/L.y*a_nor.y+sz/L.z/L.z*a_nor.z); v_c=vec4(i_col.rgb,1.); v_state=vec4(1.,i_misc.x,i_misc.z,i_misc.w); v_glow=i_misc.y;
#endif
  v_mat=mat; v_w=w; gl_Position=u_vp*vec4(w,1.);
}`;
export const SHADOW_FS = `${COMMON}
in vec4 v_state; in vec3 v_l; in vec3 v_w; flat in int v_mat;
void main(){
  if(v_mat==26) discard;
#ifdef STATIC
  if(v_l.y>v_state.x) discard;
#else
  if(v_state.w>0.&&h31(floor(v_w*14.))<v_state.w) discard;
#endif
}`;
export const SURFACE_FS = `${COMMON}
in vec3 v_w, v_l, v_n, v_ln; in vec4 v_c, v_state; flat in int v_mat; in float v_glow;
layout(location=0) out vec4 o_col; layout(location=1) out vec4 o_nor;
uniform float u_time, u_night, u_snow, u_wet; uniform vec3 u_grass, u_grass2, u_dirt, u_rock, u_sand, u_leafTint; uniform float u_leafMix; uniform sampler2D u_ground; uniform float u_mapN; uniform float u_season;
vec3 mul(vec3 c,float k){ return k>1.? mix(c,vec3(1.,.97,.86),(k-1.)) : c*mix(vec3(.62,.55,.78),vec3(1.),k); }
void main(){
#ifdef STATIC
  if(v_l.y>v_state.x) discard;
#else
  if(v_mat==26){ ivec2 q=ivec2(gl_FragCoord.xy)&3; int b=((q.x^q.y)&1)*8+(q.y&1)*4+(((q.x>>1)^(q.y>>1))&1)*2+(q.y>>1); if((float(b)+.5)/16.<v_state.w) discard; }
  else if(v_state.w>0.&&h31(floor(v_w*14.))<v_state.w) discard;
#endif
  vec3 n=normalize(v_n), a=abs(v_ln), c=v_c.rgb; float glow=v_glow, k=1.;
  vec2 uv=a.y>.8? v_l.xz : (a.x>a.z? vec2(v_l.z,v_l.y) : v_l.xy); vec2 t=floor(uv*16.); float slope=v_l.y*1.55; vec2 rf=a.x>a.z? vec2(v_l.z,slope):vec2(v_l.x,slope);
  if(v_mat==0||v_mat==18){ k=.97+.06*step(.5,h21(floor(uv*9.))); if(v_mat==18) k+=(h21(t)>.93? -.08:0.); }
  else if(v_mat==1){ float r=floor(uv.y*6.), f=fract(uv.y*6.); float s=floor((uv.x+h21(vec2(r,3.))*2.)*1.1); k=.88+.22*h21(vec2(r,s)); if(f<.18) k*=.72; else if(f>.84) k+=.08; if(h21(t)>.95) k*=.86; }
  else if(v_mat==2||v_mat==3){ float R=v_mat==2?7.:4.5; float r=floor(uv.y*R), x=uv.x*R*.5+mod(r,2.)*.5, f=fract(uv.y*R), g=fract(x); k=.86+.24*h21(vec2(r,floor(x))+floor(v_w.y*0.)); if(f<.16||g<.09) k=.7; else if(f>.82) k+=.09; }
  else if(v_mat==4){ float r=floor(rf.y*5.), x=rf.x*5.+mod(r,2.)*.5, f=fract(rf.y*5.), g=fract(x); k=.86+.2*h21(vec2(r,floor(x))); if(f<.2) k*=.7; else if(g<.12) k*=.86; else if(f>.75) k+=.07; if(a.y<.05&&a.y>-1.){ k=.9; } }
  else if(v_mat==5){ float x=floor(rf.x*18.), r=floor(rf.y*5.+h21(vec2(x,1.))*.8); k=.82+.3*h21(vec2(x,r)); if(fract(rf.y*2.4)<.1) k*=.8; }
  else if(v_mat==6){ vec3 q=floor(v_l*9.); float h=h31(q); k=.8+.18*step(.35,h)+.16*step(.8,h); k*=.82+.3*smoothstep(.0,1.3,v_l.y); c=mix(c,u_leafTint*(.8+.4*v_state.w),u_leafMix); }
  else if(v_mat==7){
    vec2 p=v_w.xz, q=floor(p*16.)/16.; float j1=vn(q*3.1), j2=vn(q*3.1+31.7); vec2 s=q+(vec2(j1,j2)-.5)*.62; int g=int(texture(u_ground,(s+u_mapN*.5)/u_mapN).r*255.+.5); int g0=int(texture(u_ground,(q+(vec2(j1,j2)-.5)*.16+u_mapN*.5)/u_mapN).r*255.+.5); if(g0==2) g=2; else if(g==2) g=1;
    float big=fbm(q*.21), h=h21(q*16.); c=mix(u_grass,u_grass2,smoothstep(.42,.52,big+(h-.5)*.12)); k=.98; if(h>.93) k=1.12; else if(h<.07) k=.84; if(fract(q.x*2.+q.y*.7)<.07&&h21(floor(q*2.))>.6) k*=.9;
    if(g==1||g==5){ c=u_dirt; k=.92+.18*h; if(h>.95) k=1.25; float e=h21(floor(q*5.)); if(e>.9) c=mix(c,u_rock,.55); }
    if(g==2){ vec2 z=q*2.6; z.x+=mod(floor(z.y),2.)*.5; vec2 f=fract(z); float st=h21(floor(z)); c=mix(u_rock,vec3(.79,.75,.72),.45); k=.8+.3*st; if(f.x<.14||f.y<.14) k=.56; else if(f.y>.78) k+=.07; }
    if(g==3){ c=u_sand; k=.95+.1*step(.6,h); if(h>.96) k=.8; }
    if(g==4){ c=mix(u_rock,u_grass2,step(.62,fbm(q*.9))*.75); k=.82+.24*vn(q*5.)+(h>.9?.1:0.); }
    if(g==6){ c=mix(u_dirt,vec3(.36,.24,.2),.45); k=fract(q.x*2.2)<.4?.76:1.; }
    c*=1.-u_wet*.18; }
  else if(v_mat==8||v_mat==22){ float s=v_w.y*3.+vn(v_w.xz*1.4+v_w.y*.6)*1.4; float h=h31(floor(v_w*vec3(8.,8.,8.))); k=.78+.2*h21(vec2(floor(s),floor((v_w.x+v_w.z)*1.7)))+.12*step(.86,h)-.14*step(h,.08); if(fract(s)<.13) k*=.76; if(v_mat==22){ float d=clamp((-v_w.y-.4)/9.,0.,1.); c=mix(mix(u_dirt,u_rock,smoothstep(.02,.22,d+.08*(h-.5))),vec3(.33,.36,.58),d*.75); } else if(a.y>.6) k+=.12; }
  else if(v_mat==9){ vec2 f=fract(uv*vec2(4.,4.)); float lit=step(.28,h21(floor(v_state.w*97.+v_l.xz*2.7+v_l.y))); vec3 day=mix(vec3(.33,.5,.68),vec3(.72,.88,.95),step(.62,fract(uv.x*1.6+uv.y*1.6))); vec3 nite=mix(vec3(.17,.17,.33),vec3(1.,.77,.36),lit); c=mix(day,nite,u_night); if(f.x<.2||f.y<.2) { c*=.6; } glow=max(glow,u_night*lit); }
  else if(v_mat==10){ k=.93+.12*step(.5,fract(uv.x*4.)); }
  else if(v_mat==11){ k=.86+.22*step(.55,fract(uv.y*2.+uv.x*.6))+.2*step(.9,fract(uv.y*1.3+uv.x+.2)); }
  else if(v_mat==12){ glow=max(glow,1.); k=1.; }
  else if(v_mat==13){ vec2 f=fract(uv*2.); k=.9+.16*mod(floor(uv.x*2.)+floor(uv.y*2.),2.)+.05*h21(t); if(f.x<.08||f.y<.08) k=.7; }
  else if(v_mat==14){ k=.8+.28*h21(vec2(floor(uv.x*13.),floor(uv.y*2.5+h21(vec2(floor(uv.x*13.),2.))*3.))); }
  else if(v_mat==15){ float w=sin(v_w.x*9.+u_time*2.)+sin(v_w.z*11.-u_time*2.4+v_w.x*4.); k=w>1.1?1.35:w<-1.2?.86:1.; }
  else if(v_mat==16){ vec3 g=u_season<.5? vec3(.5,.74,.3): u_season<1.5? vec3(.86,.77,.3): u_season<2.5? vec3(.93,.68,.26): vec3(.62,.55,.42); c=g; k=.78+.36*smoothstep(0.,.5,v_l.y)+.1*h21(t); }
  else if(v_mat==17){ float h=h31(floor(v_l*7.)+v_state.w*31.); c=h<.34? c: h<.6? vec3(1.,.83,.32): h<.8? vec3(.96,.5,.62): vec3(.98,.96,.92); if(u_season>2.5) c=mix(c,vec3(.45,.55,.4),.7); }
  else if(v_mat==19){ vec2 q=uv-vec2(0.,.75); float r=length(q*vec2(1.,.8)), an=atan(q.y,q.x); float s=sin(an*3.+r*14.-u_time*3.); c=mix(c*.35,c*1.5,step(.1,s)*.7+.2*step(.75,s)); c=mix(c,vec3(1.),smoothstep(.22,.0,r)*.5); glow=1.; k=1.; }
  else if(v_mat==20){ float q=fbm(floor(v_w.xz*9.)/9.*1.6+vec2(u_time*.12,-u_time*.08)); c=q>.6? vec3(1.,.9,.45): q>.47? vec3(1.,.55,.16): q>.36? vec3(.84,.24,.13): vec3(.32,.1,.14); glow=smoothstep(.34,.5,q); }
  else if(v_mat==21){ k=.88+.2*h21(t)+.1*step(.9,h21(t+9.)); }
  else if(v_mat==23){ float x=a.x>a.z? v_w.z:v_w.x; float st=h21(vec2(floor(x*9.),floor(v_w.y*1.8+u_time*5.+h21(vec2(floor(x*9.),4.))*9.))); c=mix(c,vec3(.93,.98,1.),st>.62?.85:st>.35?.35:0.); float d=clamp((-v_w.y-1.)/7.5,0.,1.); if(h31(floor(vec3(v_w.xz*10.,v_w.y*8.+u_time*18.)))<d*1.15) discard; glow=.25; }
  else if(v_mat==24){ c=mix(u_grass2*.86,u_grass*1.12,clamp(v_l.y*4.,0.,1.)); if(u_season>1.5&&u_season<2.5) c=mix(c,vec3(.8,.6,.28),.35); }
  else if(v_mat==25){ k=.9+.14*step(.5,h21(floor(uv*6.))); }
  else if(v_mat==26){ k=.9+.2*step(.2,v_ln.y); glow=max(glow,.5*(1.-u_night)); }
  c=mul(c,k);
  // snow lies on whatever faces the sky
  if(u_snow>0.&&v_mat!=9&&v_mat!=12&&v_mat!=15&&v_mat!=19&&v_mat!=20&&v_mat!=23){ float e=h21(floor(v_w.xz*7.)+floor(v_w.y*7.)*3.); float s=smoothstep(.42,.6,n.y+(e-.5)*.3)*step(1.-u_snow+.04,.55*e+.45*vn(v_w.xz*1.3)+.25); if(v_mat==7){ int g=int(texture(u_ground,(v_w.xz+u_mapN*.5)/u_mapN).r*255.+.5); if(g==2||g==1) s*=.35; } c=mix(c,vec3(.93,.95,1.)*(.95+.05*e),s); }
  c=mix(c,vec3(1.,1.,1.),clamp(v_state.y,0.,1.)*.75);
  o_col=vec4(clamp(c,0.,1.),1.-clamp(glow,0.,1.)*.98); o_nor=vec4(n*.5+.5,v_mat==26? .3 : v_state.z);
}`;

export const SCREEN_VS = `precision highp float; out vec2 v_uv; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); v_uv=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;

export const LIGHT_FS = `${COMMON}
in vec2 v_uv; layout(location=0) out vec4 o;
uniform sampler2D u_col, u_nor, u_dep, u_shore; uniform highp sampler2DShadow u_sh; uniform mat4 u_shvp;
uniform vec3 u_pos, u_right, u_up, u_fwd, u_sun, u_sunCol, u_skyCol, u_groundCol, u_bg1, u_bg2, u_cloud, u_water, u_deep; uniform vec2 u_half, u_res; uniform float u_depth, u_time, u_ppu, u_night, u_cloudy, u_waterY, u_mapN, u_hasWater, u_freeze, u_void, u_outline, u_island;
uniform int u_lights; uniform vec4 u_lp[40]; uniform vec4 u_lc[40]; uniform vec4 u_ring; uniform vec3 u_ringCol; uniform float u_claim, u_grid, u_bare; layout(location=1) out vec4 o_glow;
float dep(vec2 uv){ return (texture(u_dep,uv).r*2.-1.)*u_depth; }
vec3 at(vec2 uv,float d){ vec2 q=uv*2.-1.; return u_pos+u_right*q.x*u_half.x+u_up*q.y*u_half.y+u_fwd*d; }
float cloudShade(vec2 p){ return smoothstep(.52,.6,fbm(p*.055+vec2(u_time*.012,u_time*.007))); }
float shade(vec3 p,vec3 n){ vec4 s=u_shvp*vec4(p+n*.07,1.); vec3 q=s.xyz*.5+.5; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.||q.z>1.) return 1.; return texture(u_sh,vec3(q.xy,q.z-.0012)); }
vec3 lit(vec3 c,vec3 p,vec3 n,float glow,vec2 px){
  float di=(mod(px.x+px.y,2.)-.5)*.05; float d=max(dot(n,u_sun),0.); float sh=shade(p,n)*(1.-u_cloudy*.75*cloudShade(p.xz)); d=floor((d*sh+di)*4.+.6)/4.;
  vec3 L=mix(u_groundCol,u_skyCol,n.y*.5+.5)+u_sunCol*d;
  for(int i=0;i<u_lights;i++){ vec3 v=u_lp[i].xyz-p; float r=length(v)/u_lp[i].w; if(r<1.){ float a=1.-r; a=a*a*(.45+.55*max(dot(n,normalize(v)),0.)); a=floor(a*7.+.5+di*4.)/7.; L+=u_lc[i].rgb*a*u_lc[i].a; } }
  return mix(c*L,c*1.12,glow); }
vec3 sky(vec2 px){
  vec2 q=(px/u_res)*2.-1.; vec3 base=mix(u_bg2,u_bg1,clamp(v_uv.y*.75+.2+.05*(mod(floor(px.x)+floor(px.y),2.)-.5),0.,1.)); if(u_void>.5){ float s=h21(floor(px)); vec3 b=mix(u_bg2,u_bg1,floor(v_uv.y*6.)/6.); return b+(s>.9975? vec3(.35)*(.5+.5*sin(u_time*2.+s*4e4)):vec3(0.)); }
  // the ground under a floating island is cloud: find where this pixel's ray meets it
  vec3 o=u_pos+u_right*q.x*u_half.x+u_up*q.y*u_half.y; for(int i=0;i<3;i++){ float h=-24.+float(i)*4.5; vec3 g=o+u_fwd*((h-o.y)/u_fwd.y); vec2 z=floor(g.xz*2.2)/2.2; float f=fbm(z*(.06+float(i)*.018)+vec2(u_time*(.012+.006*float(i)),float(i)*9.)); float e=.6-float(i)*-.03;
    float isl=smoothstep(u_island*1.15,u_island*.7,length(g.xz-u_sun.xz*-9.)); vec3 c=mix(u_cloud,u_bg1,.42-float(i)*.16); if(f>e+.1) c=mix(c,vec3(1.),.22*(1.-u_night)); else if(f>e+.05) c=mix(c,u_cloud,.4); c*=1.-.3*isl; if(f>e) base=mix(base,c,.9); }
  if(u_night>.5){ float s=h21(floor(px)); if(s>.9985) base+=vec3(.5,.5,.6)*(.6+.4*sin(u_time*3.+s*9e4)); }
  return base; }
void main(){
  vec2 px=floor(v_uv*u_res), tx=1./u_res; float dz=texture(u_dep,v_uv).r; vec4 col=texture(u_col,v_uv), nn=texture(u_nor,v_uv);
  float d=(dz*2.-1.)*u_depth; vec3 p=at(v_uv,d), n=normalize(nn.xyz*2.-1.); bool none=dz>=1.; vec3 c; float glow=1.-col.a;
  // is there water in front of what this pixel sees?
  bool wet=false; vec3 w=p; float sd=0.; if(u_hasWater>.5&&!none&&p.y<u_waterY){ w=p-u_fwd*((p.y-u_waterY)/u_fwd.y); sd=texture(u_shore,(w.xz+u_mapN*.5)/u_mapN).r; wet=sd>.5; }
  if(none) c=sky(px);
  else if(wet){
    float s=(sd-.5)*6.; vec2 q=floor(w.xz*12.)/12.; float t=u_time*.5; float rip=vn(q*vec2(2.2,3.4)+vec2(t,-t*.6))+vn(q*4.7-vec2(t*.8,t))*.5;
    vec3 body=mix(u_water,u_deep,smoothstep(.25,1.5,s+rip*.25)); if(rip>1.13) body=mix(body,vec3(1.),.22); else if(rip<.42) body*=.93;
    // what stands on the bank, upside down
    vec3 rd=vec3(u_fwd.x,-u_fwd.y,u_fwd.z); vec3 refl=mix(u_bg1,u_cloud,.35); float hit=0.; for(int i=1;i<22;i++){ vec3 r=w+rd*(float(i)*.24)+vec3((rip-.75)*.16,0.,0.); vec3 v=r-u_pos; vec2 uv=vec2(dot(v,u_right)/u_half.x,dot(v,u_up)/u_half.y)*.5+.5; if(uv.x<0.||uv.x>1.||uv.y>1.) break; float dd=dep(uv), rz=dot(v,u_fwd); if(dd<rz-.05&&dd>rz-1.4){ vec4 m=texture(u_col,uv); refl=m.rgb*mix(u_skyCol+u_sunCol*.45,vec3(1.),1.-m.a); hit=1.; break; } }
    vec3 L=u_skyCol+u_sunCol*(.55+.25*shade(w,vec3(0.,1.,0.))); for(int i=0;i<u_lights;i++){ float r=length(u_lp[i].xyz-w)/u_lp[i].w; if(r<1.) L+=u_lc[i].rgb*(1.-r)*(1.-r)*u_lc[i].a*(.6+rip*.5); }
    c=body*L; c=mix(c,refl*(hit>.5?.92:1.)*mix(vec3(1.),u_water*1.3,.4),hit>.5?.42:.16);
    float foam=s-.16-.1*sin(u_time*1.3+vn(q*1.3)*6.); if(foam<0.) c=mix(c,vec3(.95,.99,1.)*min(L,1.15),.82); else if(abs(s-.52-.14*sin(u_time*.9+vn(q)*5.))<.05&&rip>.62) c=mix(c,vec3(1.)*min(L,1.1),.45);
    if(rip>1.22&&u_night<.5) c=vec3(1.); if(u_freeze>0.){ float cr=vn(q*2.1); vec3 ice=mix(vec3(.72,.87,.95),vec3(.9,.96,1.),step(.5,cr)); if(abs(fract(cr*5.)-.5)<.05) ice*=.86; c=mix(c,ice*L,u_freeze*step(1.-u_freeze,vn(q*.7)+.15)); }
  } else {
    // outlines: dark where something stands in front of something far behind it, light along edges that catch the sun
    float e=0., hi=0.; float th=.26+2.6/u_ppu; for(int i=0;i<4;i++){ vec2 o2=i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,1):vec2(0,-1); vec2 uv=v_uv+o2*tx; float q=dep(uv); if(q-d>th) e=1.; else if(abs(q-d)<th*.7){ vec3 m=texture(u_nor,uv).xyz*2.-1.; if(dot(n-m,vec3(.35,1.,.35))>.55) hi=1.; } }
    c=col.rgb; vec3 base=lit(c,p,n,glow,px); if(hi>.5&&e<.5) base=mix(base,base*1.32+.03,.75*(1.-glow)); if(e>.5) base=mix(base,base*vec3(.34,.27,.42),u_outline*(1.-glow*.8)*(nn.a>.2&&nn.a<.4? .12 : 1.)); c=base;
    // the edge of the town's land, and the building grid
    if(u_claim>0.&&n.y>.8&&p.y<.3&&p.y>-.1){ float r=length(p.xz); vec2 g=abs(fract(p.xz)-.5); if(u_grid>.5&&r<u_claim&&max(g.x,g.y)>.5-.6/u_ppu) c=mix(c,vec3(1.,1.,.9),.2); float cd=abs(r-u_claim); if(cd<.09&&fract(atan(p.z,p.x)*24.+u_time*.15)<.62) c=mix(c,vec3(1.,.93,.62),.75); }
    if(u_ring.w>0.&&n.y>.5){ float r=length(p.xz-u_ring.xz); if(abs(r-u_ring.w)<1.2/u_ppu+.03||(r<u_ring.w&&mod(px.x+px.y,3.)<1.)) c=mix(c,u_ringCol,abs(r-u_ring.w)<1.2/u_ppu+.03?.9:.35); }
  }
  // whatever is picked out has a bright rim
  float me=nn.a; if(me<.5){ for(int i=0;i<4;i++){ vec2 o2=i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,1):vec2(0,-1); vec4 m=texture(u_nor,v_uv+o2*tx); if(m.a>.5&&texture(u_dep,v_uv+o2*tx).r<1.) { c=vec3(1.,.96,.72); } } }
  o=u_bare>.5&&none&&c!=vec3(1.,.96,.72)? vec4(0.) : vec4(c,1.); o_glow=none||wet||(nn.a>.2&&nn.a<.4)? vec4(0.) : vec4(c*glow*glow,0.);
}`;
/** Light that spills over: what glows (kept beside the picture while it is drawn), softened at half the size. u_dir: one step, in texture units. */
export const BLUR_FS = `precision highp float; in vec2 v_uv; out vec4 o; uniform sampler2D u_img; uniform vec2 u_dir;
void main(){ vec3 c=texture(u_img,v_uv).rgb*.2; for(int i=1;i<6;i++){ float f=float(i), w=exp(-f*f*.09)*.185; c+=(texture(u_img,v_uv+u_dir*f*1.35).rgb+texture(u_img,v_uv-u_dir*f*1.35).rgb)*w; } o=vec4(c,1.); }`;

/** pixelfx pictures standing in the world, a texture layer each, facing the viewer. */
export const FX_VS = `precision highp float;
layout(location=0) in vec4 i_at; layout(location=1) in vec4 i_box; layout(location=2) in vec4 i_uv; layout(location=3) in vec4 i_more;
uniform mat4 u_vp; uniform vec2 u_res; uniform float u_depth; out vec3 v_uv; out float v_a; out vec2 v_texel;
void main(){ vec2 q=vec2(gl_VertexID&1,(gl_VertexID>>1)&1); vec4 p=u_vp*vec4(i_at.xyz,1.); vec2 o=(p.xy*.5+.5)*u_res; o=floor(o+.5); o+=vec2(mix(i_box.x,i_box.z,q.x),mix(i_box.y,i_box.w,q.y)); vec2 u=vec2(i_more.x>.5?1.-q.x:q.x,1.-q.y); v_uv=vec3(u*i_uv.xy,i_uv.z); v_a=i_more.y; v_texel=vec2(i_uv.w); gl_Position=vec4(o/u_res*2.-1.,p.z-i_at.w/u_depth,1.); }`;
export const FX_FS = `precision highp float; precision highp sampler2DArray; in vec3 v_uv; in float v_a; in vec2 v_texel; layout(location=0) out vec4 o; layout(location=1) out vec4 o_glow; uniform sampler2DArray u_fx;
void main(){ vec4 c; if(v_texel.x>1.3){ vec2 s=vec2(.25*v_texel.x)/vec2(textureSize(u_fx,0).xy); c=(texture(u_fx,v_uv+vec3(s,0.))+texture(u_fx,v_uv+vec3(-s,0.))+texture(u_fx,v_uv+vec3(s.x,-s.y,0.))+texture(u_fx,v_uv+vec3(-s.x,s.y,0.)))*.25; } else c=texture(u_fx,v_uv); if(c.a+c.r+c.g+c.b<.02) discard; o=c*v_a; float hue=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)); /* smoke and dust are grey and give no light; magic is coloured, or pure light with nothing behind it */ o_glow=vec4(c.rgb*clamp(hue*1.1+(1.-c.a)*.9,0.,1.)*.75,c.a*.8)*v_a; }`;

export const FINAL_FS = `${COMMON}
in vec2 v_uv; out vec4 o; uniform sampler2D u_img, u_soft; uniform float u_glow; uniform vec2 u_res, u_frac, u_out; uniform float u_scale, u_time, u_rain, u_snowing, u_fog, u_flash, u_fade, u_night, u_vig; uniform vec3 u_fogCol; uniform vec2 u_scroll;
void main(){
  vec2 a=(v_uv*u_out)/u_scale+u_frac; vec2 px=floor(a); vec3 c=texelFetch(u_img,ivec2(clamp(px,vec2(0.),u_res-1.)),0).rgb;
  // the light around lamps, lava and magic, one step to an art pixel like everything else
  if(u_glow>0.){ vec3 g=texture(u_soft,(px+.5)/u_res).rgb*u_glow; c+=g*(1.-min(c,vec3(1.))*.55); }
  vec2 w=px+u_scroll;
  if(u_rain>0.){ for(int i=0;i<2;i++){ float s=1.+float(i)*.6; vec2 q=vec2(w.x+w.y*-.22,w.y+floor(u_time*330.*s)); float col=floor(q.x/(5.+float(i)*4.)); float y=q.y+h21(vec2(col,float(i)))*190.; float r=h21(vec2(col,floor(y/46.)+float(i)*7.)); if(r<u_rain*.42&&mod(y,46.)<9.*s&&mod(q.x,5.+float(i)*4.)<1.) c=mix(c,vec3(.72,.84,1.),.34); } }
  if(u_snowing>0.){ for(int i=0;i<3;i++){ float s=1.+float(i)*.5, z=13.+float(i)*6.; vec2 q=vec2(w.x+sin(u_time*.7+w.y*.02+float(i))*5.,w.y+u_time*26.*s); vec2 id=floor(q/z), f=mod(q,z); vec2 r=vec2(h21(id+float(i)*3.),h21(id+9.+float(i)))*(z-3.); if(h21(id+4.)<u_snowing*.7&&f.x>=floor(r.x)&&f.x<floor(r.x)+(i==2?2.:1.)&&f.y>=floor(r.y)&&f.y<floor(r.y)+(i==2?2.:1.)) c=mix(c,vec3(1.),.88); } }
  if(u_fog>0.){ float f=fbm(floor(w/3.)*3.*.012+vec2(u_time*.05,u_time*.015)); c=mix(c,u_fogCol,u_fog*smoothstep(.34,.74,f)*.75); }
  vec2 v=v_uv-.5; c*=1.-dot(v,v)*u_vig; c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.1); c+=u_flash*vec3(.8,.85,1.); c=mix(c,vec3(.06,.04,.1),u_fade); o=vec4(c,1.);
}`;
