from PIL import Image,ImageDraw
im=Image.new('RGB',(1024,1024),'#101010')
d=ImageDraw.Draw(im)
for y in [620,475,330]:
 d.line([(180,y),(512,y+165),(844,y)],fill='#e7c56c',width=60,joint='curve')
d.line([(180,330),(512,165),(844,330)],fill='#e7c56c',width=60,joint='curve')
for size in [192,512]:
 im.resize((size,size),Image.Resampling.LANCZOS).save(f'public/icon-{size}.png')
