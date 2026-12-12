import type Phaser from 'phaser';

// Eight-pixel half sprites mirrored at the centre of a 16px frame.
const masks = [
  [
    '...k...k','..kHk.kH','..kLHkHL','..kMMLLL','.kkDDDDD',
    '.kLLHHLL','.kDWWDDW','..kDDLLD','kkkHLLDD','kHLkDDHH',
    'kLMkLHHL','kMMkDLLD','kDDkMDDM','.kkkLMMk','...kDDMk','...kkkkk',
  ],[
    '..k..k..','..H..H.W','..LHHLHL','...HMLLL','..kHHHLH',
    '..kLDFFD','.kHLFWFF','.kHLDFFM','kHLLLDDH','kMLHLHHW',
    'kDMkMLHL','.kkkLHHL','..kMLHLH','.kMLHHLL','kMLHLLHH','kkkkkkkk',
  ],[
    '.kk....k','kLHk..kM','kHLk.kMH','kMDkkHHL','kMDkMLLL',
    'kMDkDWWD','kMDkFFDD','.kkkMLHH','kHHkkMLD','kLMkLDDD',
    'kDDkLHLL','kFFkDMMH','.kkkDHHM','...kLLMk','...kMDDk','...kkkkk',
  ],[
    '.......k','......kL','.....kHL','....kLMM','...kLDDD',
    '..kLMDDD','..kLDWWD','..kMDDDD','.kLMMDDH','kLMkMLLL',
    'kMMkMDHM','.kkMLLDD','..kLMMDD','.kMMDMDM','kMDkDkkD','kD.k...k',
  ],[
    'k.....k.','LHk...LH','kLLkk.HL','kLMLLkML','kMDMMkHH',
    'kMDkDHLW','kMk.kLDD','kDk.kHLF','kHkkMLHH','kkkLMLDD',
    '.kLLLHMM','kLMMkMHH','kMDkkLHL','kk.kLMDk','..kHHLDk','..kkkkkk',
  ],
];
export function bakeWardens(scene:Phaser.Scene):void {
  const tones=[
    [0xc1ffe2,0x48d6a3,0x15817b],[0xeeffff,0x8adfff,0x416bc5],
    [0xffe89c,0xf88843,0x993944],[0xe2b7ff,0x995be8,0x512b89],[0xfffee3,0xffc342,0xc76427],
  ];
  masks.forEach((rows,i)=>{
    const key='warden'+(i+1);
    if(scene.textures.exists(key))return;
    const texture=scene.textures.createCanvas(key,16,16)!;
    const ctx=texture.getContext();
    const [H,L,M]=tones[i]!;
    const palette:Record<string,number>={H:H!,L:L!,M:M!,k:0x130f26,D:0x292039,W:0xfffa97,F:0xffb889};
    rows.forEach((row,y)=>[...row].forEach((p,x)=>{
      if(p==='.')return;
      ctx.fillStyle='#'+palette[p]!.toString(16).padStart(6,'0');
      ctx.fillRect(x,y,1,1);ctx.fillRect(15-x,y,1,1);
    }));
    texture.refresh();
  });
}
