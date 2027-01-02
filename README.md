# 羽球物語

直向的手機羽球遊戲（網頁 PWA）：用手指滑動打出高遠、殺球、放網、撲球，還有花式打法。加到主畫面就能全螢幕、離線玩。

- 版本：1.59.0
- 程式：Three.js 0.160、@pixiv/three-vrm 3.4.5（從 jsDelivr 載入）

## 角色授權
- `m2/player.vrm`：改自 VRoid 官方範本 AvatarSample_C。依 VRoid 官方使用條件，可修改、可免費再散布、不需標註；**禁止收費散布此模型檔**、禁止改標成 CC0。https://vroid.pixiv.help/hc/en-us/articles/4402394424089
- `m2/cc0_D～G.vrm`：VRoid 官方 β 版範本（AvatarSample_1～4，千駄ヶ谷渋／ビビ／ヴィータ／ヴィクトリア・ルービン），pixiv Inc. 以 CC0 釋出。https://vroid.pixiv.help/hc/en-us/articles/4402614652569
- `m2/cc0_S2.vrm`（颯）：VRoid 官方 β 版範本「桜田史利矢」（Sakurada Fumiriya），pixiv Inc. 以 CC0 釋出，檔案內授權欄位為 CC0；改過後腦髮型和髮色、縮小貼圖（tools/fix_hayate.py）。同上連結。
- `m2/cc0_H.vrm`（玄）：VRoid 官方 β 版範本「HairSample_Male」，pixiv Inc. 以 CC0 釋出，檔案內授權欄位為 CC0；縮小貼圖（tools/shrink_vrm.py）。同上連結。
- `m2/cc0_R1.vrm`（玲司）：用上面兩個 CC0 範本組成的新角色——身體、臉、帽 T 取自 HairSample_Male，頭髮取自 桜田史利矢（左右翻轉、剪短），換過髮色、瞳色、衣服顏色（tools/make_reiji.py）。
- `m2/cc0_L2.vrm`（琉璃）：用兩個 CC0 範本組成的新角色——身體、臉、衣服取自 AvatarSample_3（ヴィータ），頭髮取自 AvatarSample_4（ヴィクトリア，左右翻轉），換過髮色、瞳色、衣服顏色（tools/make_ruri.py）。
- `m2/cc0_Y1.vrm`（曜）：用兩個 CC0 範本組成的新角色——身體、臉、衣服取自桜田史利矢，頭髮取自 HairSample_Male（左右翻轉），換過髮色、瞳色、衣服顏色（tools/make_yo.py）。
- `m2/ao_*.vrm`（青）、`m2/cat_*.vrm`（貓耳的新衣服）：改自 player 的運動服版（tools/make_ao.py：換髮色、眼睛、加眼鏡和衣服），授權同 `m2/player.vrm`。其中 `*_xhood*`（帽 T 長袖／短袖）的帽 T 和黑長褲取自 HairSample_Male（CC0），照骨頭位置對齊後換上。
- `m2/kit_*.vrm`（運動套裝，每人五套）、`models/kit/*.webp`（衣服圖案）：衣服是照角色的身體用程式做的（tools/make_kit.py），圖案自己畫。部分零件取自同一批 CC0 範本：短裙和鞋子改自 AvatarSample_1，帽子和男鞋改自 HairSample_Male。`kit_P_*`（貓耳）、`kit_A_*`（青）的身體授權同 `m2/player.vrm`，其餘為 CC0 範本改的。這些檔案只存跟本人模型不一樣的部分（gzip），要跟同一個人的模型拼起來才能用（src/character.js 的 kitBuf）。
- 以上模型放在 `m2/` 的都拿掉了臉的表情形狀（tools/strip_morph.py；遊戲不做表情），其他不變。

## 場館
- `models/arena/` 的看台、牆、燈、大樓、椰子樹、海是自己用 Blender 做的（blender/arena/build.py、build_out.py），光影和遠景用 Cycles 算好。櫻花小鎮的房子、山、高架橋、雲（build_live.py、clouds.py），還有會動的海、電車、海鷗（src/live.js）也都是自己做的。裁判（`ump1.glb`）改自 CC0 範本「桜田史利矢」（tools/make_ump.py）；坐姿和手勢照世界羽聯公開的裁判規定和手冊自己擺（src/umpire.js），沒有用手冊的圖片。觀眾是用上面的 CC0 角色拍成的小圖。
- 用到 Poly Haven 的素材（全部 CC0）：地板 laminate_floor_02、草地 leafy_grass、沙 coast_sand_01、石磚 concrete_pavers，天空 kloofendal_48d_partly_cloudy_puresky、the_sky_is_on_fire，櫻花樹改自 jacaranda_tree（花改成粉紅）。https://polyhaven.com/license

## 動作資料
- 正手挑球（`src/strokes_data.js`）：從「羽球小教室-挑球（Net Lift）」抓出骨架再修改，作者 黃嘉欣羽球小教室，授權 CC BY 3.0（https://creativecommons.org/licenses/by/3.0/ ），原片 https://www.youtube.com/watch?v=G96Jzvpd0-0
- 跨步的腿（`src/character.js` 的 LEG）：從「羽球小教室-挑球（Net Lift）」和「羽球小教室-網前挑球」量骨架再修改，作者、授權同上（CC BY 3.0），第二支原片 https://www.youtube.com/watch?v=-LhCrnk7VYc
- 跳殺的身體、腿和手臂（`src/strokes_data.js` 的 JUMP、JARM）：從「How to jump smash in badminton」抓出骨架再修改，作者 Badminton Ting Tong，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=VLi28coFP2Q
- 反手挑球（`src/strokes_data.js` 的 TRK 逐格上半身、`src/character.js`）：從影片抓出骨架再修改。「Rückhand Unterhand Clear (6)」，作者 KNSU，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=5rWsYFAfdtM ；「反手拍挑球」，作者 黃嘉欣羽球小教室，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=Q4-yicel6WQ
- 正手、反手放網（`src/strokes_data.js` 的 TRK 逐格上半身、`src/character.js`）：從影片抓出骨架再修改。「正反手網前放小球」，作者 黃嘉欣羽球小教室，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=so0MT8fTkMY
- 反手平抽（`src/strokes_data.js` 的 TRK 逐格上半身、`src/character.js`）：從影片抓出骨架再修改。「羽球小教室–反手拍抽球」，作者 黃嘉欣羽球小教室，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=aHba-3B-c20
- 正手平抽（`src/strokes_data.js` 的 TRK 逐格上半身、`src/character.js`）：從影片抓出骨架再修改。「羽球小教室-正手拍平球（Drive）」，作者 黃嘉欣羽球小教室，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=e0c794hPlWg
- 擋網、接殺和防守站姿（`src/character.js`）：逐格骨架（`src/strokes_data.js` 的 TRK2）再修改。「羽球小教室–防守」，作者 黃嘉欣羽球小教室，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=gjHBuG6P2Pc
- 反手高遠（`src/character.js`）：逐格骨架（`src/strokes_data.js` 的 TRK2）再修改。「羽球小教室–反手後場長球」，作者 黃嘉欣羽球小教室，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=UW0ed-ymbKo
- 正手推球（`src/character.js`）：逐格骨架（`src/strokes_data.js` 的 TRK2）再修改。「羽球小教室-正手拍網前推球」，作者 黃嘉欣羽球小教室，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=knqW1yr557c
- 反手發球（`src/character.js`）：量骨架的角度再修改。「羽球小教室–反手發球」，作者 黃嘉欣羽球小教室，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=TZMJ6YBIri8
- 正手發高遠球（`src/character.js`）：逐格骨架（`src/strokes_data.js` 的 TRK2）再修改。「Hoher Aufschlag (1)」，作者 KNSU，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=q8kLjvW1Nb4
- 正手撲球、繞頭頂（`src/character.js`）：逐格骨架（`src/strokes_data.js` 的 TRK2）再修改。「正手撲球及發力」https://www.youtube.com/watch?v=PxzCYLpvhg8 、「繞頭拍」https://www.youtube.com/watch?v=yCI84yaKA5M ，作者 黃嘉欣羽球小教室，經作者同意使用（不是創用 CC，要用請自己問作者）
- 反手推球收拍（`src/character.js`）：逐格骨架（`src/strokes_data.js` 的 TRK2）再修改。「羽毛球基本技术之反手推球」，作者 Yi Tai，經作者同意使用（不是創用 CC，要用請自己問作者），原片 https://www.youtube.com/watch?v=_HghCku-PjM
- 搓球（`src/character.js`）：逐格骨架（`src/strokes_data.js` 的 TRK2）再修改。「正手搓球｜如何又貼又旋」，作者 葉師傅教羽球，經作者同意使用（不是創用 CC，要用請自己問作者），原片 https://www.youtube.com/watch?v=P47m0wuRDRQ
- 接發球站姿（`src/character.js`）：量骨架的角度再修改。「奇數位接發球」，作者 黃嘉欣羽球小教室，經作者同意使用（不是創用 CC，要用請自己問作者），原片 https://www.youtube.com/watch?v=hcPacGMwBIo
- 吊球、切球（`src/strokes_data.js` 的 DROP、`src/character.js`）：逐格骨架（`src/strokes_data.js` 的 TRK2）再修改。「Vorhand Überkopf Drop (5)」，作者 KNSU，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=GXjWemDLJO0
- 反手勾對角收拍（`src/character.js`）：逐格骨架（`src/strokes_data.js` 的 TRK2）再修改。「羽球小教室-反手拍勾對角」，作者 黃嘉欣羽球小教室，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=dmSvLV8I8FA
- 左後場反手的轉身和跨步（`src/footwork.js`）：量骨架的步序、時間、轉身角度再修改。「羽球小教室-後場反拍對角」，作者 黃嘉欣羽球小教室，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=pKJs97N0XPE
- 得分、失分反應和休息時的站姿（`src/strokes_data.js` 的 REACT）：同一個資料庫（79_69、79_74、80_43、113_16、111_28、40_11）。
- 走回發球位置的走路（`src/strokes_data.js` 的 WALK）：動作捕捉資料，一個完整走路週期。資料來源 CMU Graphics Lab Motion Capture Database（07_01），可自由用於研究和商業用途。The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. BVH 轉檔：Bruce Hahne
- 接發球前舉拍（`src/strokes_data.js` 的 READYUP）：逐格骨架，拍子那隻手影片裡有一部分被擋住，用推估的。「奇數位接發球」，作者 黃嘉欣羽球小教室，經作者同意使用（不是創用 CC，要用請自己問作者），原片 https://www.youtube.com/watch?v=hcPacGMwBIo
- 反手發球準備（`src/strokes_data.js` 的 SERVEUP_B）：逐格骨架再修改，拍面角度是推估的。「羽球小教室–雙打發球」，作者 黃嘉欣羽球小教室，創用 CC 姓名標示（CC BY），原片 https://www.youtube.com/watch?v=v3L6k_xmpqQ
- 正手發球準備（`src/strokes_data.js` 的 SERVEUP_F）：逐格骨架再修改，拍子那隻手有一部分被擋住，用推估的。「Hoher Aufschlag (1)」，作者 KNSU，創用 CC 姓名標示（CC BY），原片 https://www.youtube.com/watch?v=q8kLjvW1Nb4
- 左後場反手的步序、轉身快慢、跑動時的拿拍（`src/footwork.js`、`src/character.js`）：量骨架的角度再修改（沒有用影片裡的比賽轉播片段）。作者 Badminton Insight https://www.youtube.com/watch?v=8QMCAK3O7FU 、小圆子羽毛球 https://www.youtube.com/watch?v=kafyROtdvTc ，經作者同意使用（不是創用 CC，要用請自己問作者）
- 單打的站位、步數、分腿墊步的時間、接發球和發球站姿、跑動速度上限（`src/main.js`、`src/character.js`）：從一整局比賽量出位置和時間再修改；只用了數字，沒有放影片畫面，也沒有做球員的樣子。來源「Men's singles badminton, game 1 | Every rally with AI shot tracking」，作者 shuttlesense https://www.youtube.com/watch?v=3E12cYJXZpo ，改作自「Future BAdminton | Larosh Khan vs Murad Ali | National badminton championship 2026」，作者 Muteeb S. Dar https://www.youtube.com/watch?v=dXys-OqXjg0 ，授權 CC BY 3.0（https://creativecommons.org/licenses/by/3.0/ ）
- 反手撲球（`src/character.js`）：逐格骨架（`src/strokes_data.js` 的 TRK2）再修改。作者 Shuttle Life，經作者同意使用（不是創用 CC，要用請自己問作者），原片 https://www.youtube.com/watch?v=HzvG0Pdzwmg
- 背後擊球（`src/character.js`）：逐格骨架（`src/strokes_data.js` 的 TRK2）再修改。作者 shuttler studio，經作者同意使用（不是創用 CC，要用請自己問作者），原片 https://www.youtube.com/watch?v=-VwTahEl8Jo
- 胯下擊球（`src/character.js`）：逐格骨架（`src/strokes_data.js` 的 TRK2）再修改（沒有用影片裡的比賽轉播片段）。作者 Sweet Spot Badminton，經作者同意使用（不是創用 CC，要用請自己問作者），原片 https://www.youtube.com/watch?v=YJ8BNsu1xRQ
- 魚躍救球（`src/character.js`）：逐格骨架（`src/strokes_data.js` 的 DIVE_TRACK、DIVE_L、DIVE_R），手腳落點再修改；起身時的兩隻腳骨架被身體擋住抓不準，改照畫面上看得到的落腳點做。作者 Fat guy is not fat anymore，經作者同意使用（不是創用 CC，要用請自己問作者），原片 https://www.youtube.com/watch?v=o-3CgkktuO4
- 高遠球的身體和手臂（`src/strokes_data.js` 的 CLEAR、TRK2）：從「Vorhand Überkopf Clear (3)」抓出骨架再修改，作者 KNSU，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=MB9R-6KX6o4
- 殺球的身體和手臂（`src/strokes_data.js` 的 SMASH、TRK2；擊球那 0.1 秒的手臂用上面高遠球的，收拍用跳殺那支影片的）：從「Smash Grundschlagübung (1)」抓出骨架再修改，作者 KNSU，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=YBb04uyZU8c
- 反手發短球：逐格骨架（`src/strokes_data.js` 的 TRK2）再修改。「Kurzer Rückhandaufschlag (1)」，作者 KNSU，創用 CC 姓名標示（CC BY），原片 https://www.youtube.com/watch?v=iyC2XOw9O5E
- 反手發高球、平球：逐格骨架（`src/strokes_data.js` 的 TRK2）再修改。「羽球小教室–雙打發球」，作者 黃嘉欣羽球小教室，創用 CC 姓名標示（CC BY），原片 https://www.youtube.com/watch?v=v3L6k_xmpqQ
- 繞頭頂的手臂：逐格骨架（`src/strokes_data.js` 的 TRK2）再修改（示範者沒有真的打球，是空揮）。作者 黃嘉欣羽球小教室，創用 CC 姓名標示（CC BY），原片 https://www.youtube.com/watch?v=GjTi9-1PIIQ
- 後場小跳的兩腳交換（`src/strokes_data.js` 的 SCIS）：逐格骨架再修改。作者 Badminton Insight，經作者同意使用（不是創用 CC，要用請自己問作者），原片 https://www.youtube.com/watch?v=8QMCAK3O7FU
- 雙打等球的站姿（`src/character.js` 的 DBL）：量骨架的角度再修改，兩手的前後是估的。作者 ShuttleRocks，創用 CC 姓名標示（CC BY），原片 https://www.youtube.com/watch?v=6TcqBzS4LLk
- 1.48.28 起，下面這些動作改用（或加上）新的影片，抓出逐格骨架再修改（`src/strokes_data.js` 的 TRK3；上面同名的舊來源只剩部分角度）。慢動作的倍率是估的，被身體擋住的手用前後補間。全部經作者同意使用（不是創用 CC，要用請自己問作者）：
  - 發平快球：Badminton Famly https://www.youtube.com/watch?v=cn_QHS-vpUw ；正手撲球：Badminton Famly https://www.youtube.com/watch?v=sJcWuXcH7kQ ；反手高遠：Badminton Famly https://www.youtube.com/watch?v=GqHK8-wKcLo
  - 反手撲球：Basicfeather https://www.youtube.com/watch?v=OJEhnjyC_zY ；背後擊球（拿拍手的前後是推估的）、胯下擊球、反手接殺：Basicfeather https://www.youtube.com/watch?v=-BlbuEFowVc
  - 正手推球：Badminton Justin https://www.youtube.com/watch?v=layZB9fB0Ps ；反手推球的左手：Badminton Justin https://www.youtube.com/watch?v=9phTRu_CRZ0
  - 反手搓球：Jacobs Badminton https://www.youtube.com/watch?v=x9BNKHd_tbE ；正手勾對角：葉師傅教羽球 https://www.youtube.com/watch?v=0AUksu1rViw ；繞頭頂：Prit Pachu https://www.youtube.com/watch?v=BDLzp_pYcDM
  - 1.48.30（逐格）：殺球的身體、左手、揮拍和收拍，Badminton Famly https://www.youtube.com/watch?v=dsyGElreEWU ；正手勾對角，Badminton Famly https://www.youtube.com/watch?v=1EMnJGQlslM ；只有左手：正手搓球 FeatherBaller https://www.youtube.com/watch?v=RVybgaQYwTI 、正手撲球 Badminton Justin https://www.youtube.com/watch?v=BZMjowahMmU 、反手撲球 Basicfeather https://www.youtube.com/watch?v=On05SbL8aYM 、反手高遠 Shuttle Life https://www.youtube.com/watch?v=HWdY4wyERSA 。量來核對：背後擊球 Badminton Insight https://www.youtube.com/watch?v=XsyLMuIXVKk
  - 1.48.32（逐格、取多次平均）：左右兩邊接殺的大跨步，Jacobs Badminton https://www.youtube.com/watch?v=a7ajExQKOvY ＋ Shuttle Life https://www.youtube.com/watch?v=7lweeeyWo7I ；殺球引拍的右手，thejym https://www.youtube.com/watch?v=HNVC5PVJyPQ
  - 量數值再修改（不是逐格）：接完反手側回中間的腳步，羽球密碼 https://www.youtube.com/watch?v=cefX-IpwqPs ；起動和往後場的第一步轉身，Modu https://www.youtube.com/watch?v=QB87_BwrKb8 、Badminton Justin https://www.youtube.com/watch?v=XSuJrxCd3jQ ；轉身跑後場撈低球的最後兩步，How視頻 https://www.youtube.com/watch?v=eiiYpbCJ3Nc ；魚躍後起身的落腳點和髖部，Basicfeather https://www.youtube.com/watch?v=Q5I01VCSQRE ；雙打防守站姿，Jacobs Badminton https://www.youtube.com/watch?v=QfBFWBwX4p4 ；雙打輪轉的站位、速度、身體朝向，Badminton Famly https://www.youtube.com/watch?v=A-fGBSWH4tY；全場跑動時的重心高度、骨盆跟著腳轉，羽球密碼 https://www.youtube.com/watch?v=o81rR6M0jUI；全場跑動的重心和膝蓋（核對用），黃嘉欣羽球小教室 https://www.youtube.com/watch?v=1d-NrsY99zk
- 步伐（`src/footwork.js`、`src/character.js` 的步序、時間、髖部高度）：從 4 支步法教學影片抓出骨架再修改，作者 黃嘉欣羽球小教室，授權 CC BY（YouTube 創用 CC 姓名標示），原片 https://www.youtube.com/watch?v=AalX1ASyKsI 、 https://www.youtube.com/watch?v=GjTi9-1PIIQ 、 https://www.youtube.com/watch?v=GKM3D4Goxzc 、 https://www.youtube.com/watch?v=-S_tH2Mrk3E
- 兩點連貫步伐（`src/footwork.js`、`src/character.js`：後場、側邊、回位的步序和落腳點）：從「14種必學羽球兩點連貫步伐」抓出骨架再修改，作者 包建邦羽毛球，經作者本人同意使用（不是創用 CC，請勿從這裡再轉用），原片 https://www.youtube.com/watch?v=o4leIIsgEmY
