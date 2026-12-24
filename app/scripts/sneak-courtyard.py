# Original procedural models for the Arbor Sneak & Freeze miniature courtyard.
# Blender 4.3.2, factory scene. All distances in metres, +Y into the scene.
# blender -b --factory-startup -t 4 --python-exit-code 1 -P scripts/sneak-courtyard.py -- output portrait morning 100
import bpy, math, random, sys, os
from math import pi, cos, sin, atan2
from mathutils import Vector
root, kind, light, pct = sys.argv[sys.argv.index('--')+1:]
random.seed(34)
rng = random.uniform
pick = random.choice
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = 'CYCLES'
S.cycles.samples = 16 if int(pct)>50 else 5
S.cycles.use_denoising = False
S.cycles.max_bounces = 2
S.cycles.diffuse_bounces = 1
S.cycles.glossy_bounces = 1
S.cycles.sample_clamp_indirect=3
S.render.image_settings.file_format='WEBP'
S.render.image_settings.quality=86
S.render.resolution_percentage=int(pct)
S.view_settings.view_transform='AgX'
S.view_settings.look='AgX - Medium High Contrast'
night=light=='dusk'
P=kind=='portrait'
scene=kind in ['portrait','landscape']
S.render.film_transparent=not scene
S.render.image_settings.color_mode='RGB' if scene else 'RGBA'
os.makedirs(root,exist_ok=True)
def rgb(c):
 return [((i/255+.055)/1.055)**2.4 for i in bytes.fromhex(c)]
def put(o):
 S.collection.objects.link(o)
 return o
def look(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()
cam=put(bpy.data.objects.new('Lens',bpy.data.cameras.new('Lens')))
S.camera=cam
S.world=bpy.data.worlds.new('Open air')
S.world.use_nodes=True
bg=S.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value=(*rgb('8CA7E0' if night else 'D1E3FE'),1)
bg.inputs[1].default_value=0.65 if night else 1.10
def lamp(typ,xyz,col,energy,size,target=(0,0,0)):
 l=bpy.data.lights.new('Source',typ);l.energy=energy;l.color=rgb(col)
 if typ=='SUN': l.angle=size
 elif typ=='AREA':l.shape='DISK';l.size=size
 else:l.shadow_soft_size=size
 o=put(bpy.data.objects.new('Source',l));o.location=xyz;look(o,target)
 return o
S.use_nodes=True
comp=S.node_tree
comp.nodes.clear()
raw=comp.nodes.new("CompositorNodeRLayers")
soft=comp.nodes.new("CompositorNodeBlur")
soft.filter_type="GAUSS";soft.size_x=soft.size_y=2 if scene else 1
comp.links.new(raw.outputs['Image'],soft.inputs['Image'])
out=comp.nodes.new("CompositorNodeComposite")
if scene:
 clean=comp.nodes.new("CompositorNodeBilateralblur")
 clean.iterations=2; clean.sigma_space=2.5; clean.sigma_color=.28
 comp.links.new(soft.outputs[0],clean.inputs[0])
 comp.links.new(soft.outputs[0],clean.inputs[1])
 comp.links.new(clean.outputs[0],out.inputs[0])
else:comp.links.new(soft.outputs[0],out.inputs[0])
if scene:
 lamp('SUN',(-5,-1,6),'FFCF8E' if night else 'FFF0CE',.5 if night else 4.5,.14 if night else .085)
 lamp('SUN',(-2,-6,6),'FFC488' if night else 'FFF3EA',.55 if night else 1.0,.45)
else:
 lamp('AREA',(-3,-3,4.3),'FFF2DE',650,3)
 lamp('AREA',(3,-1.5,2),'C7DBFF',275,3)
 lamp('AREA',(1,2,3),'FFE3AA',440,2)
materials={}
def mat(c):
 if c in materials:return materials[c]
 m=bpy.data.materials.new(c);m.use_nodes=True
 sh=m.node_tree.nodes.get("Principled BSDF")
 sh.inputs['Base Color'].default_value=(*rgb(c[:6]),1)
 sh.inputs['Roughness'].default_value=.29 if c.endswith('+') else .66
 if c.endswith('+'):sh.inputs['Metallic'].default_value=.4
 if c.endswith('!'):
  sh.inputs['Emission Color'].default_value=(*rgb(c[:6]),1);sh.inputs['Emission Strength'].default_value=6 if night else 2
 if c.endswith('~'):
  tree=m.node_tree; tex=tree.nodes.new('ShaderNodeTexNoise');tex.inputs["Scale"].default_value=54
  bump=tree.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.23;bump.inputs['Distance'].default_value=.023
  tree.links.new(tex.outputs['Fac'],bump.inputs['Height']);tree.links.new(bump.outputs['Normal'],sh.inputs['Normal'])
 materials[c]=m
 return m
meshcache={}
def item(data,k,c,pos,rot=(0,0,0),scale=(1,1,1),bevel=0):
 if k not in meshcache:
  vs,fs,soft=data()
  mesh=bpy.data.meshes.new('Shape');mesh.from_pydata(vs,[],fs);mesh.update()
  if soft:
   for f in mesh.polygons:f.use_smooth=True
  mesh.materials.append(mat(c));meshcache[k]=mesh
 o=put(bpy.data.objects.new('Courtyard',meshcache[k]));o.material_slots[0].link='OBJECT';o.material_slots[0].material=mat(c)
 o.location=pos;o.scale=scale;o.rotation_euler=rot
 if bevel:
  b=o.modifiers.new('Rounded edges','BEVEL');b.width=bevel;b.segments=3;b.harden_normals=True
 return o
def box(p,d,c,b=0,r=(0,0,0)):
 def geom():
  return ([(x*d[0]/2,y*d[1]/2,z*d[2]/2) for z in [-1,1] for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]],[(3,2,1,0),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)],False)
 return item(geom,('b',*d),c,p,r,bevel=b)
def lathe(p,profile,c,n=24,r=(0,0,0),sz=(1,1,1)):
 def geom():
  v=[(rad*cos(a*2*pi/n),rad*sin(a*2*pi/n),z) for z,rad in profile for a in range(n)]
  f=[(i*n+a,i*n+(a+1)%n,(i+1)*n+(a+1)%n,(i+1)*n+a) for i in range(len(profile)-1) for a in range(n)]
  return v,f,True
 return item(geom,('l',tuple(profile),n),c,p,r,sz)
def ball(p,d,c,r=(0,0,0),n=14):
 def geom():
  v=[(cos(a*2*pi/n)*sin(t*pi/n),sin(a*2*pi/n)*sin(t*pi/n),-cos(t*pi/n)) for t in range(n+1) for a in range(n)]
  return v,[(t*n+a,t*n+(a+1)%n,(t+1)*n+(a+1)%n,(t+1)*n+a) for t in range(n) for a in range(n)],True
 return item(geom,('s',n),c,p,r,d)
def rod(p,q,w,c,end=1,n=12):
 a=Vector(p);b=Vector(q);h=(b-a).length
 return lathe((a+b)/2,[(-.5,0),(-.49,1),(.49,end),(.5,0)],c,n,(b-a).to_track_quat('Z','Y').to_euler(),(w,w,h))
def band(p,w,h,c):return lathe(p,[(0,0),(0,w*.95),(.04*h,w),(.96*h,w),(h,w*.95),(h,0)],c)
def arch(x,y,z,r,wide,deep,c):
 for i in range(19):
  a=pi*(i+.5)/19
  box((x+(r+wide*.5)*cos(a),y,z+(r+wide*.5)*sin(a)),(wide,deep,2*(r+wide*.45)*sin(pi/38)),c,.014,(0,-a,0))
def curl(points,w,c):
 cr=bpy.data.curves.new('Cord','CURVE');cr.dimensions='3D';cr.bevel_depth=w;cr.bevel_resolution=3;cr.resolution_u=7
 s=cr.splines.new('BEZIER');s.bezier_points.add(len(points)-1)
 for bp,p in zip(s.bezier_points,points):bp.co=p;bp.handle_left_type=bp.handle_right_type='AUTO'
 cr.materials.append(mat(c));put(bpy.data.objects.new("Cord",cr))
cream="FFE5B3";teal="197E84";ink="254458";jade=['277353','418348','729B42','9DBA48','417E57'];clay="CE6140";wood="A3532D";gold="F1A533+";lightbulb="FFCF67!"
def flowers(x,y,z,sz,count=26,palette=('FD6574','FF974E','D83055','FCA5AC')):
 for i in range(count):
  a=rng(0,6.29);d=rng(.15,.9);u=x+cos(a)*sz*d;v=y+sin(a)*sz*d;t=z+sz*rng(-.12,.3)
  ball((u,v,t),(.28*sz,.16*sz,.39*sz),pick(jade),(0,rng(-.9,.9),a),7)
  if i%2==0:
   ball((u,v,t+.32*sz),(.18*sz,.15*sz,.14*sz),pick(palette),n=8)
   ball((u,v-.12*sz,t+.39*sz),(.07*sz,)*3,'FFCC69',n=6)
def pot(x,y,z,h,c=clay):
 lathe((x,y,z),[(0,0),(0,.3),(.06,.31),(.13,.31),(.68,.45),(.78,.45),(.79,.5),(.92,.5),(.95,.47),(.94,.38),(.81,.35),(.8,0)],c,28,sz=(h,h,h))
 for dz,w in [(.68,.46),(.86,.506)]:band((x,y,z+dz*h),w*h,.036*h,cream)
def tree(x,y,z,h,lemon=False):
 rod((x,y,z),(x,y,z+.75*h),h*.046,wood,.51)
 for j in range(6):
  a=j*2.4
  rod((x,y,z+.35*h),(x+h*.22*cos(a),y+h*.22*sin(a),z+h*(.62+.04*j)),h*.023,wood,.45)
 for i in range(76 if lemon else 42):
  a=i*2.4;u=rng(-.94,.98);t=(1-u*u)**.5;d=rng(.13,.24)*h
  v=(x+cos(a)*t*d,y+sin(a)*t*d,z+.74*h+u*h*.2)
  ball(v,(h*.11,h*.1,h*.09),pick(jade[:4] if u>.1 else jade[:3]),(0,a,0),9)
  if lemon:
   for k in range(3):
    ball((v[0]+h*.085*cos(a),v[1]+h*.085*sin(a),v[2]+h*.067*(k-1)),(h*.082,h*.029,h*.032),pick(jade),(0,rng(-1,1),a),9)
   if i%4==0:ball((x+cos(a)*t*.31*h,y+sin(a)*t*.31*h,v[2]-.035*h),(.049*h,.048*h,.057*h),"FFBD19",(.18,.3,0))
def courtyard():
 w,h=(1260,2240) if P else (2240,1260)
 S.render.resolution_x=w;S.render.resolution_y=h
 horizon=400 if P else 250
 px=1050 if P else 1140
 gy=1.75*px/(250 if P else 130)
 cx=.19 if P else 0
 cam.location=(0,0,1.75);cam.rotation_euler=(pi/2,0,0)
 cam.data.sensor_fit='HORIZONTAL';cam.data.lens=36*px/w
 cam.data.shift_y=(horizon-h/2.8)/w
 # Sky and distant ridge, in layers behind the parapet.
 sky=box((0,gy+32,10),(160,.1,78),'B2DFF4!')
 sky.visible_diffuse=False;sky.visible_glossy=False;sky.visible_shadow=False
 nodes=sky.material_slots[0].material.node_tree
 tex=nodes.nodes.new('ShaderNodeTexCoord');sep=nodes.nodes.new('ShaderNodeSeparateXYZ');grad=nodes.nodes.new('ShaderNodeValToRGB')
 for key,t,c in zip(grad.color_ramp.elements,[.41,.61],['FFBC87','385294'] if night else ['FFF4DB','61B6DF']):
  key.position=t;key.color=(*rgb(c),1)
 sh=nodes.nodes.get('Principled BSDF');sh.inputs['Emission Strength'].default_value=1.0 if not night else .56
 nodes.links.new(tex.outputs['Generated'],sep.inputs[0]);nodes.links.new(sep.outputs['Z'],grad.inputs[0]);nodes.links.new(grad.outputs[0],sh.inputs['Emission Color'])
 for i in range(10):
  x=rng(-28,28);z=rng(8,17)
  for j in range(5):ball((x+rng(-2,2),gy+27,z+rng(-.45,.45)),(rng(2,4),1,rng(.28,.8)),'FFD6BB!' if night else "FFFCED",n=10)
 for i in range(14):
  ball((-35+i*5,gy+21,0),(rng(5,10),3,rng(3.8,7.2)),pick(["9AB9BD","83A8B0","98B9CC"]),n=18)
 for i in range(34):
  x=-24+1.5*i;z=rng(2,5);y=gy+rng(10,14)
  box((x,y,z/2),(2,1.6,z),pick(["FCC99A","F4CBAE","F2D7AB"]),.07)
  box((x,y,z),(2.2,1.8,.25),'CD7351',.07)
  for u in [-.45,.45]:box((x+u,y-.81,z-.6),(.35,.14,.48),teal,.04)
 for side in (-1,1):
  for i in range(12):
   x=side*(1.6+i*.88);y=gy+rng(1.35,3.85);z=rng(2.4,5.5)
   ball((x,y,z*.5),(.52,.53,z*.5),pick(["316959","427B5C","31736B"]),n=13)
 # Travertine pavers. Keep the centre quiet so the path and silhouette read.
 box((0,gy/2,-.16),(31,gy+1,.18),"AF8069")
 for j in range(int(gy/.56)+2):
  y=j*.56+.26
  span=min(18,int(y*(.66 if P else 1.10)/.8)+2)
  for i in range(-span,span+1):
   x=(i+(j%2)*.5)*.81
   box((x,y,-.055),(.803,.554,.11),pick(["EFC995~","E8C095~","E7B68B~","E9BE8F~","F1CE9D~","E9C19C~"]),.014)
 # Plaster perimeter, limestone courses and deep turquoise gateway.
 wall='F2AA73~'; cap='F8D2A1'
 box((0,gy+.20,1.23),(36,.4,2.46),wall,.05)
 box((0,gy+.13,2.44),(36,.55,.16),cap,.04)
 for ht,c in [(.12,'905C46'),(.25,'AB704F'),(2.28,'AB704F')]:
  box((0,gy-.025,ht),(35,.09,.11),c,.02)
 for s in [-1,1]:
  x=cx+1.42*s
  box((x,gy-.14,1.61),(.55,.61,3.32),cap,.055)
  for ht in [.19,2.5,3.13,3.35]:box((x,gy-.13,ht),(.69,.75,.15),cream,.035)
  ball((x,gy-.15,3.57),(.2,.2,.25),clay)
  for i in range(3):
   xx=cx+s*(3.8+3.65*i)
   box((xx,gy-.03,1.89),(3.35,.22,3.78),pick(['E88668~','FFD393~','D56E4E~']),.045)
   for k in range(18):rod((xx-1.74+k*.205,gy-.32,3.79),(xx-1.74+k*.205,gy+.24,4.01),.115,pick(['B74A2F','ED7543','C96037']))
   for d in [-.73,.73]:
    wx=xx+d
    box((wx,gy-.16,2.3),(.82,.1,1.40),cream,.07)
    box((wx,gy-.24,2.3),(.65,.1,1.18),ink,.045)
    for q in [-1,1]:
     box((wx+q*.165,gy-.31,2.3),(.315,.064,1.05),teal,.025)
     for m in range(9):box((wx+q*.165,gy-.36,1.88+.1*m),(.26,.07,.037),'369892',.012,(.35,0,0))
    box((wx,gy-.33,1.67),(.96,.48,.12),cap,.03)
    box((wx,gy-.42,1.81),(.75,.25,.21),clay,.043)
    flowers(wx,gy-.4,1.98,.36,18)
   for t in [-1,1]:
    pot(xx+t*1.2,gy-.76,0,.63,teal)
    flowers(xx+t*1.2,gy-.76,.57,.44)
  for k in range(2):
   x1=cx+s*(2.1+1.41*k)
   pot(x1,gy-.75,0,.66,clay)
   tree(x1,gy-.75,.55,1.24+.55*k)
  # Trees and flowering planters frame the nearer paving stones.
  for i in range(4):
   y=gy*(.81-.158*i);x=s*(y*(.43 if P else .69)+.18)
   pot(x,y,0,.66,clay if i%2 else teal)
   if i<2:tree(x,y,.57,3 if i==0 else 2.4)
   flowers(x,y,.58,.54,31)
  for i in range(20):
   y=gy*rng(.16,.88);x=s*y*rng(.19 if P else .32,.42 if P else .76)
   for k in range(4):
    ball((x+rng(-.08,.08),y+rng(-.16,.16),.024),(.018,.044,.009),pick(["E85A46","FDEFBD","E69D3B","DB4C66"]),(0,0,rng(0,6)))
 # Recessed arch, fanlight and paneled gate.
 box((cx,gy-.17,1.0),(2.39,.4,2.09),ink,.051)
 ball((cx,gy-.15,2), (1.15,.23,1.15),ink,n=32)
 for i in range(14):
  x=(i-6.5)*.15
  h=1.94+math.sqrt(max(0,1.065**2-x**2))
  box((cx+x,gy-.396,h*.5),(.148,.053,h),pick(["197D80","17787B","1C8786"]),.016)
 for i in range(2):
  box((cx+(-1 if i==0 else 1)*1.145,gy-.433,1.01),(.19,.19,2.02),cream,.023)
 arch(cx,gy-.43,2.0,1.04,.21,.19,cream)
 for z in [.28,1.86]: box((cx,gy-.44,z),(2.13,.09,.138),'17575B',.017)
 for j in [-1,1]:
  ball((cx+.157*j,gy-.531,1.17),(.068,.059,.069),gold)
  for z in [.28,1.86]:
   box((cx+j*.847,gy-.5,z),(.41,.062,.066),gold,.011)
 # Catenaries with little lanterns. Stay above the start position.
 for k in range(2):
  y=gy*(.82-.25*k); span=y*(.84 if not P else .56)
  z=3.56+.37*k if P else 3.45+.34*k
  def at(t):return (t*span,y+.18*t,z+1.2*t*t-.62*t*(-1)**k)
  curl([at(i/5) for i in range(-6,7)],.016,ink)
  for j in range(-10,11):
   x,y1,z1=at(j/10)
   rod((x,y1,z1),(x,y1,z1-.11),.023,wood)
   ball((x,y1,z1-.145),(.052,.052,.079),lightbulb,n=9)
   if night and j%4==0:lamp("POINT",(x,y1,z1-.21),"FFAE52",28,.21)
 for side in [-1,1]:
  if night:lamp("POINT",(cx+side*1.45,gy-1.12,2.1),"FF933B",140,.36)
 # A distant crown and leaves over the arch, no overhang across the hero.
 for i in range(28):
  side=pick([-1,1]);x=cx+side*rng(1.65,7.5)
  ball((x,gy+1.1,rng(3.5,4.25)),(rng(.65,1.3),.8,rng(.63,1.17)),pick(jade[:3]),n=11)
 for j in range(12):
  x=cx+pick([-1,1])*rng(1.8,5.3)
  flowers(x,gy-.20,3.83,.66,25,('FC547B','E62C58','FEA88F'))
 for s in [-1,1]:
  for k in range(24):
   y=1.17 if P else 2.2
   x=s*y*((.51 if P else .77)-rng(0,.23))
   z=rng(.1,.34)
   ball((x,y,z),(.15,.13,.044),pick(jade),(.1,rng(-.8,.8),rng(-1,1)),10)
def save(name):
 S.render.filepath=os.path.join(root,name+'.webp')
 bpy.ops.render.render(write_still=True)
if scene:
 courtyard();save(kind+'-'+light)
def frame(w,h,height,target,pitch=.13,yaw=.0):
 S.render.resolution_x=w;S.render.resolution_y=h
 cam.data.type='ORTHO';cam.data.ortho_scale=height*max(1,w/h)
 cam.location=(8*sin(yaw),-8*cos(yaw),target+8*pitch)
 look(cam,(0,0,target))
def cat(pose):
 frame(406,480,2.59,1.185,.14,.065)
 back=pose in ('looking','sunglasses')
 listen=pose=='tell'
 eyes=pose in ('counting','tell')
 toe='FFDEAB';fur='EB7D25';stripe='9D3F20';dark='37222A';nose="C3594E"
 for i in range(4):
  a=pi*(i+.5)/2
  rod((.48*cos(a),.46*sin(a),.016),(.33*cos(a),.33*sin(a),.67),.065,teal,1.06,20)
  ball((.47*cos(a),.45*sin(a),.063),(.067,.067,.062),gold)
 band((0,0,.23),.41,.041,'144457')
 band((0,0,.625),.505,.11,teal)
 band((0,0,.681),.513,.029,gold)
 ball((0,0,.739),(.495,.495,.091),'2AA7A6~',n=24)
 # Bent tail and its cream tip sit clear of the stool.
 tail=[(.17,.02,1.04),(.51,-.16,.94),(.64,-.24,.72),(.72,-.28,.46),(.86,-.29,.48),(.91,-.24,.63)]
 curl(tail,.093,fur)
 for p in [(.683,-.272,.55),(.642,-.24,.72)]:
  ball(p,(.1,.107,.054),stripe,(.1,-.27,0))
 ball(tail[-1],(.106,.108,.145),toe,(.17,.1,0))
 ball((0,0,1.135),(.425,.36,.481),fur,n=30)
 for s in [-1,1]:
  ball((s*.32,-.052,.964),(.177,.226,.221),fur)
  ball((s*.24,-.227,.87),(.164,.22,.102),toe)
  for k in [-1,1]:ball((s*.24+k*.057,-.432,.874),(.014,.016,.045),'C88D57')
 ball((0,-.31,1.12),(.283,.108,.31),toe,n=23)
 band((0,0,1.361),.405,.115,'168A91')
 ball((0,-.409,1.321),(.097,.082,.112),gold)
 ball((0,-.498,1.288),(.019,.015,.031),ink)
 ball((0,0,1.768),(.632,.503,.537),fur,n=38)
 for s in [-1,1]:
  # Rounded tapered ears swivel apart when counting.
  a=s*(.72 if pose=='counting' else .29 if listen else .42)
  cx=.385*s
  for k,d in enumerate([fur,"F59B86"]):
   lathe((cx,-.051-k*.095,2.005),[(0,.22),(.15,.168),(.346,.074),(.381,.032),(.39,0)],d,30,r=(0,a,0),sz=(1-k*.32,.72-k*.4,(1.18 if listen else 1)-k*.17))
  for j in range(2):
   ball((s*(.552-.018*j),-.156+j*.14,1.70-.10*j),(.073,.19,.054),stripe,(0,.33*s,.02))
 if back:
  # Rotate only the seated cat, keeping its stool and the cast shadows in place.
  for x in [-.22,0,.22]:
   ball((x,.373,1.973),(.065,.10,.294),stripe,(-.46,.19*x,0))
  for j in range(3):
   ball((0,.316,1.14-.112*j),(.186,.066,.037),stripe)
  if pose=="sunglasses":
   for sign in [-1,1]:
    box((sign*.64,-.024,1.857),(.114,.642,.133),ink,.055,(.12,0,0))
    box((sign*.68,-.273,1.813),(.154,.187,.318),'143041+',.059)
    box((sign*.704,-.158,1.85),(.061,.045,.072),gold,.012)
   curl([(-.68,-.11,1.86),(-.483,.329,1.882),(0,.515,1.898),(.483,.329,1.882),(.68,-.11,1.86)],.049,'1D2B45')
  # The rear head is symmetrical. Keep the tail facing the same side.
  for obj in list(S.objects):
   if obj.type=='MESH' and obj.location.z>1.25 and obj.location.y<0:
    obj.location.y=-obj.location.y if obj.location.z<1.5 else obj.location.y
  # Look from behind with the real backs of the ears facing the camera.
  cam.location=(.28,8,2.31);look(cam,(0,0,1.185))
  return
 for x in [-.21,0,.21]:
  ball((x,-.331,2.117),(.056,.072,.19 if x else .225),stripe,(.73,-.45*x,.11))
 for s in [-1,1]:
  ball((s*.112,-.446,1.658),(.208,.115,.155),toe,n=22)
  for j in range(2):
   curl([(s*.17,-.542,1.637-j*.043),(s*.385,-.496,1.678-j*.078),(s*.63,-.405,1.666-j*.1)],.0087,'FFF2D2')
  if pose=='laughing':
   curl([(s*.135,-.49,1.85),(s*.237,-.481,1.916),(s*.324,-.42,1.865)],.028,dark)
  else:
   ball((s*.235,-.448,1.85),(.082,.043,.102),dark+'+',n=22)
   ball((s*.235-.017,-.488,1.896),(.027,.014,.029),"FFFFFF!")
  if eyes:
   x=s*(.24 if not listen else .29)
   y=-.571 if not listen else -.532
   z=1.85 if not listen else 1.69
   rod((s*.318,-.275,1.124),(x,y,z),.126,fur,1.04)
   ball((x,y,z),(.175,.131,.188),toe,n=23)
   for j in [-1,0,1]:ball((x+j*.085,y-.044,z+.126-abs(j)*.027),(.067,.07,.084),toe)
  else:
   ball((s*.234,-.341,1.123),(.107,.118,.261),fur,(.15,s*.13,0))
   ball((s*.208,-.422,.949),(.129,.132,.102),toe)
 if pose=='laughing':
  ball((0,-.502,1.556),(.118,.076,.126),dark)
  ball((0,-.548,1.497),(.066,.033,.048),nose)
 else:
  for s in [-1,1]:curl([(0,-.569,1.675),(s*.052,-.565,1.622),(s*.106,-.56,1.648)],.011,dark)
 ball((0,-.567,1.7),(.066,.044,.051),nose)
def props(k):
 if k=='bench':
  frame(568,400,1.26,.54,.23,-.26)
  for s in [-1,1]:
   x=s*.58
   for y in [-.21,.21]:rod((x,y,0),(x,y,.49),.045,teal)
   box((x,0,.433),(.115,.66,.104),teal,.033)
   rod((x,.23,.35),(x,.31,1.01),.044,teal)
   curl([(x,.245,.65),(x,-.13,.671),(x,-.25,.59),(x,-.25,.44)],.035,teal)
  for i in range(4):
   box((0,-.205+.136*i,.494),(1.58,.132,.07),pick(['CD743D','B15B35']),.02)
  for j in range(3):
   box((0,.188+.015*j,.667+.14*j),(1.56,.084,.13),['AE5630','D88343','CC7335'][j],.025,(-.12,0,0))
   for s in [-1,1]:ball((s*.58,.144+.015*j,.666+.14*j),(.024,.02,.024),gold)
 if k=='lantern':
  frame(154,512,2.59,1.22,.115,.21)
  lathe((0,0,0),[(0,0),(0,.27),(.08,.268),(.11,.2),(.16,.19),(.2,.138),(.24,.138),(.28,.115),(1.6,.063),(1.72,.18),(1.79,.205),(1.8,0)],ink,26)
  for z,w in [(.15,.2),(.26,.131),(1.49,.092),(1.68,.144),(1.79,.211),(2.205,.266)]:band((0,0,z),w,.035,gold)
  ball((0,0,2.02),(.175,.174,.261),lightbulb)
  for i in range(6):
   a=i*pi/3
   rod((.18*cos(a),.18*sin(a),1.8),(.244*cos(a),.244*sin(a),2.215),.018,ink)
  lathe((0,0,2.23),[(0,0),(.01,.316),(.051,.31),(.139,.081),(.19,.058),(.2,0)],teal,8)
  ball((0,0,2.453),(.062,.064,.073),gold)
 if k=='lemon-tree':
  frame(336,516,2.685,1.264,.13,0)
  pot(0,0,0,.80,teal)
  tree(0,0,.65,1.813,True)
 if k in ['wool','lemon','bell']:
  frame(220,220,1,.48,.12,0)
  if k=='bell':
   lathe((0,0,0),[(.09,0),(.09,.36),(.141,.39),(.21,.31),(.4,.284),(.57,.25),(.68,.166),(.76,.062),(.76,0)],gold,36)
   band((0,0,.199),.328,.04,'BD471E')
   ball((0,0,.106),(.114,.114,.112),wood)
   curl([(.088*cos(a*pi/8),0,.81+.112*sin(a*pi/8)) for a in range(17)],.038,gold)
  if k=='lemon':
   ball((0,0,.4),(.33,.308,.39),'FFC01E~',(0,-.56,0),28)
   ball((.204,0,.074),(.092,.096,.084),'FFAD12')
   ball((.041,0,.807),(.221,.066,.091),'46843C',(0,.3,0))
   rod((-.143,0,.686),(-.204,0,.891),.023,wood)
  if k=='wool':
   ball((0,0,.49),(.37,)*3,'C32F4C')
   for i in range(21):
    t=i*.28
    curl([(.38*cos(a*pi/10)*cos(t),.38*cos(a*pi/10)*sin(t),.49+.38*sin(a*pi/10)) for a in range(21)],.035,pick(["DF4D68","EE7086","BA234C"]))
   curl([(-.17,-.28,.33),(-.23,-.33,.015),(.19,-.3,.035),(.44,-.21,.078)],.034,"DF4D68")
if not scene:
 for k in (['counting','tell','looking','laughing','waiting','sunglasses'] if kind=='cat' else ['lemon-tree','bench','lantern','lemon','wool','bell']):
  random.seed(16)
  for o in list(S.objects):
   if o.type in ['MESH','CURVE']:bpy.data.objects.remove(o,do_unlink=True)
  if kind=='cat':cat(k)
  else:props(k)
  save(k)
