from PIL import Image;import glob,os
os.makedirs('/home/claude/atlas/data/vth',exist_ok=True)
for f in glob.glob('vthp/*.png'):
  k=int(os.path.basename(f)[:-4]);i=Image.open(f).convert('RGBA');a=i.split()[3].point(lambda x:255 if x>60 else 0);bb=a.getbbox();S=i.width
  if bb and k not in(0,1,2,3,4):
    cx=(bb[0]+bb[2])/2;cy=(bb[1]+bb[3])/2;h=max(bb[2]-bb[0],bb[3]-bb[1])/2*1.04;h=max(h,S*.2);i=i.crop((int(cx-h),int(cy-h),int(cx+h),int(cy+h)))
  elif bb: 
    # corps entier : cadré du crâne aux genoux
    h=(bb[3]-bb[1]);cx=(bb[0]+bb[2])/2;e=h*.36;i=i.crop((int(cx-e),int(bb[1]-6),int(cx+e),int(bb[1]-6+2*e)))
  i.resize((400,400),Image.LANCZOS).save(f'/home/claude/atlas/data/vth/{k}.webp',quality=80,method=6)
