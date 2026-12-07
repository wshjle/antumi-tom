# 林思雨 · Lin Siyu

![林思雨的站姿](preview.png)

桌面安装包随附林思雨。在 **设置 → Pet** 选择「林思雨」，首次使用时点「安装并使用」即可离线安装。要让角色出现在其他窗口上方，把运行模式切换到「独立桌面」。

源码预览可在项目根目录运行 `pnpm dev:lin-siyu`，从本目录读取资源包。

林思雨的姿势、步态和闲置动画均按每帧 512 × 512 像素导出。十二帧步态沿用原站姿的身材比例，承重脚落在同一基线上。骨骼、眼睛和贴边锚点沿用 256 × 256 的逻辑坐标。独立桌面贴边时，她以平时的大小两手扶边、侧身探看，左右两侧朝向屏幕中央，坐姿的鞋底与站姿对齐。默认使用原画中的眼睛，可在「设置 → Pet → 行为 → 眼睛追踪」为她打开静止姿势的鼠标视线跟随。

![林思雨的完整步态](walk-preview.webp)

站姿与坐姿各播放 40 帧呼吸循环。累计站立 60–120 秒后，从资源包的闲置表演里随机抽一段播放一次。目前的表演是 80 帧的摸发垫步，播放 6.4 秒后回到站姿。独立桌面在表演结束后依次休息、坐下、小睡，再起身。行走、拖动或任务状态变化都可打断表演；开启减少动态效果时显示静帧。

等待、写笔记、审阅、失落、小睡和贴边探看分别播放 80 帧循环。拖起时悬挂动作播放 40 帧，双手固定，头发和双脚随身体摆动。每帧 80 毫秒。累计写笔记 60–120 秒后，随机播放一次「停笔思考」（3.2 秒）或「重读笔记」（4.16 秒），再继续写字。

演示使用 `work/sumi-demo/` 保存测试数据。已安装旧版时，在「设置 → Pet」点「更新并使用」。`sumi-1.8.1.zip` 包含四张基础图集、七张按姿势读取的循环图集、一张写笔记表演图集和 `manifest.json`。资源格式见[宠物创作指南](../../../docs/branding/pets/creating-your-pet.md)。

<details>
<summary>图像生成提示词</summary>

两张图集均使用内置 ImageGen 生成。姿势图以用户提供的角色设定为参考，步态图使用原站姿作为角色参考，并按[十二帧步态参考图](walk-guide.png)标记近侧右肢、远侧左肢与支撑脚。

**姿势**

Use the attached character as the identity reference. Create a production-ready transparent anime chibi desktop companion sprite atlas, landscape 4:3 aspect, exactly FOUR evenly spaced columns by THREE evenly spaced rows, one COMPLETE isolated full-body pose centered per equal square cell, generous gutters, no clipping. Same young adult woman in every cell with very long near-black hair with bangs, broad ivory headband, pearl drop earrings, violet-gray anime eyes with visible highlights, ivory long sleeved blouse with small black ribbon bow and a short ruffled skirt, opaque black tights and simple black flats. Two-and-a-half-head-tall collectible game chibi, big head, clean fine charcoal line art, readable silhouette, muted warm cel shading. Preserve outfit and hairstyle across every pose. All face screen-right in a gentle 3/4 view with both eyes visible, never alternate direction. No text, grid lines, scenery, ground, shadow outside character, background or checkerboard. Order, left to right: ROW 1 neutral standing arms down / waiting clasping hands / busy concentrating writing in a small notebook / reviewing a small sheet of paper. ROW 2 disappointed with head lowered / smiling and waving one hand / airborne joy jump with both feet lifted and knees bent / sitting on an invisible ledge legs dangling. ROW 3 sleeping curled up eyes fully closed, hair cushions head / hanging with hands held above head, legs dangling / neutral standing duplicate / fast running stride towards right with hair swept back. Every figure complete and of same head size, including useful padding all four sides. True alpha transparency. This is a professional game asset export, no numbering.

**步态**

Production game sprite sheet, four columns by three rows, twelve equal square frames, transparent background. Image 1 is Lin Siyu's EXACT character model, costume, face and line quality. Image 2 is the exact animation exposure sheet to trace: the same cell number in the output must reproduce the limbs in that exact cell of image 2. This is a single cyclic walk to screen RIGHT, seen in the same three-quarter view throughout. Ink and color the skeleton in each cell with full character artwork. Keep the torso size, head, shoulders and hips registered consistently. Black long hair, ivory headband, pearl earrings, ruffled ivory blouse with tiny black chest bow, dark tights and charcoal flats. Near anatomical RIGHT arm comes out of the viewer-left shoulder; RIGHT leg is nearer and occludes the left leg when crossing. The DARK BLUE limbs in the guide are her RIGHT side (near, always foreground), PALE BLUE limbs are her LEFT side (far, always behind). Both legs wear black tights: use subtly deeper, cooler shadow on her FAR left leg throughout and warmer highlight on her NEAR right leg so identity is instantly legible. Outlines of near leg continue uninterrupted even where knees overlap. Never switch layering when ankles pass. The near sleeve has warm ivory light, far sleeve cooler shade, both hands relaxed and open.
F1 right heel forward, left toes back, right hand furthest BACK. F2 right bears weight, left heel lifts. F3 right planted, left foot swings toward hip. F4 right support underneath, left passes in the air; right hand passes hip. F5 right still supports, left knee ahead. F6 (row 2 col 2) near RIGHT foot stays planted BEHIND, far LEFT leg reaches FORWARD still slightly airborne; near right hand forward. F7 left heel lands forward as right toes finish push-off at back; right hand reaches front extreme. F8 (row 2 col 4) left leg continues bearing weight, right knee bends and right foot starts swinging forward from BEHIND; maintain walk, never pause. F9 right foot swings in from back. F10 (row 3 col 2) left supports under hip, near right knee passes bent, right foot lifted underneath. F11 (row 3 col 3) left support trails, right knee and airborne shoe reach ahead. F12 right heel extends just before next F1, left toes still support. Hands travel along one continuous low pendulum arc opposite the same-side leg, pass thigh at F4 and F10; no raised guard, fists, waving, or switching hands. Same hand shapes and sleeve lengths throughout. One planted shoe on a shared baseline in EVERY frame, natural heel roll, no jump. Trace guide stride widths and phase progression closely. All faces the same size, short natural bob and tiny follow-through at hair tips only. Keep all artwork inside each separate square. True alpha. Remove guide colors, mannequin, ground, lines and text. No labels, grid or scenery.

**原站姿比例校准**

Match the standing reference's head-to-body ratio and original skirt length. In an extended stance, the exposed tights and flats together measure about one third of crown-to-sole height. Keep her shoes their original size and preserve the natural shortening of the bent swing leg. Use the same camera and body scale across all twelve exposures.

**桌面扶边探看**

Draw one new finished game sprite using the supplied standing Lin Siyu sprite as the exact character and style reference. New pose: the girl is HIDING behind the LEFT vertical edge of the screen and peeking out curiously toward the RIGHT into the room, gripping the invisible left doorjamb with both hands at DIFFERENT heights. The camera sees her cheek, both violet eyes, tilted head, one full shoulder, bent elbows, the front part of her ivory blouse and ruffled hem, a little black stockinged leg and toe. Her hips remain mostly concealed to the left while her shoulders lean out to the right. Her wrists and gently curled fingertips explicitly hook back around the same vertical edge on the LEFT, one near her cheek and the other near her waist. Illustrate the fingertips, bent arm anatomy and natural connection to her torso clearly. A smooth transparent vertical occlusion line on the left side of the figure can cut off ONLY the part of hair/torso/legs still hidden behind the screen; the face is fully visible to the right of that line, and blouse and arms extend below her neck. Like a character peeking around the corner. Maintain her original two-and-a-half-head chibi proportions, rounded head, long black hair, ivory hairband, pearl drop earrings, long-sleeved off-white blouse with tiny black ribbon bow, dark tights and flats. Match the original lineweight, cel shading, face proportions and color palette. Playful inquisitive expression. One coherent whole character drawing in the same style, no vignette bust, no floating head, no detached hands, no upside-down pose. Isolated on genuine transparent background. The doorjamb itself is INVISIBLE: no post, door, wall drawing, vertical stroke, backdrop or ground shadow, no UI, no numbers. Use enough transparent padding to hold every visible part of the drawing.

</details>
