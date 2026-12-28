# 素材与测量数据

[素材库](../index.html)与[拼装台](../index.html#studio)共用同一套 SVG。素材分为 193 件项目对应、32 件透明框、175 件分层部件、24 件补充素材和 21 件中心卡扩展。坐标单位为像素。

## 查找与组合

- [grid-index.csv](grid-index.csv) 按编号列出名称、路径、字节数、画布、可见范围、字样和文件校验值。
- [manifest.json](manifest.json) 保存单件素材、分层关系、定位数据与组合规则。assets 为项目对应，additional 为其余素材。按 id 升序合并两组即可得到完整的网格顺序。补充素材可在末尾追加编号。[系列索引](../README.md)列出了各组范围。识别素材来源时请查对应的数组和路径。
- [positions.csv](positions.csv) 列出项目原图与当前成品的位置、尺寸和差值。[variants.csv](variants.csv) 给出不同条件的落点。独立图片无父级时坐标留空。
- [components.csv](components.csv) 记录图层顺序和局部位置。[reuse.csv](reuse.csv) 记录制作时使用的源件。各版成品均可单独使用。
- [compositions.json](compositions.json) 与 [extra-plans.json](extra-plans.json) 合计 42 套整卡实例。`all-arrows` 和 `stamp-25th` 分别含 20 周年、25 周年钢印。[field-center.json](field-center.json) 记录经典中心卡的 PSD 形状、图层与配色。

## 字形和检查

- [fonts.csv](fonts.csv) 记录字体文件来源和校验值。[svg-audit.csv](svg-audit.csv) 记录每份素材的文字与匹配方式。
- [rush-glyphs.csv](rush-glyphs.csv) 对应九个主字和 18 个成品。主字来自用户提供的 FOT-キアロ Std B.ttf，保留每 em 1000 单位的 CFF 原始轮廓。横向 em 为 113 px，纵向为 105 px。局部原点横坐标为 37，基线为 133，地为 134，闇、魔、罠为 136。日文注音由独立部件提供。
  - 主字采用单层零偏移暗影，颜色为 `#0b0105`。炎、光、神的投影大小为 4 px，其余为 3 px。风的不透明度为 30%，其余为 35%。
  - SVG 用高斯模糊近似 PSD 投影。标准差取投影大小的 0.43 倍，按横纵缩放分别换算到字形坐标。将模糊后的 alpha 放大至 1.25 倍来近似 20% 扩展，再扣除字面内部，保留半透明字面下的球底颜色。
- [letter-bounds.csv](letter-bounds.csv) 和 [letter-placement.csv](letter-placement.csv) 记录文字余量。[render-checks.csv](render-checks.csv)、[sampling.csv](sampling.csv)、[assembly-checks.csv](assembly-checks.csv) 分别记录原大、缩小和拼装检查。
- [surface-audit.csv](surface-audit.csv) 列出纹理与噪声节点。当前资源与图谱的文件摘要由 `pnpm atlas:check` 核对。
- [sources.csv](sources.csv) 和 [measurements.json](measurements.json) 是扫描与实物测量依据。测量受裁切、透视和印刷影响。实际落版请查 positions 与 variants。

### 周年钢印

- [115 号](../index.html#asset-115)和 [445 号](../index.html#asset-445)都以 600 ppi 版模落位。25 周年采用 PSD 矢量蒙版的 54 条闭合轮廓，合并为一个奇偶填充路径，保留字样和星芒镂空。
- 图案框与含抗锯齿框分别取 Edge 原大像素中 alpha 至少为 128 和 1 的范围。缩小检查将原 SVG 直接按 1/4、1/8 尺寸四舍五入绘制，等效面积比例以同一引擎原大的平均 alpha 为基准。灰底用中性灰 128。拼装检查对比分层绘制与单文件 SVG，分层时将钢印按正片叠底绘制。
- 浏览器读取整卡 SVG 时以 `mix-blend-mode: multiply` 叠印。Skia 的 SVG 解码器忽略该模式，拼装时另给出滤镜，按白底上的绿色通道反算等效黑色墨量。此灰度近似仅用于图谱的整卡 SVG，卡片类在两端均直接将钢印作正片叠底。

[实卡核对](../VALIDATION.md)说明整卡复核的范围和排除项。[render-offsets.csv](render-offsets.csv)保存逐部位的扫描位置减去导出位置，正值向右、向下。`样本` 列与来源表对应，卡背使用 B1–B6。

## 连接箭头

- [标记位置](link-markers.csv)记录亮暗状态、扫描拟合和各方向落点。直向箭头的底边覆盖插画开口外侧一行或一列，内沿左、上、右、下坐标分别为 171、376、1223、1428。素材 85 和 86 负责直向，旋转得到其余三向。
- [底边检查](link-baselines.csv)以同一张扫描的邻近框线为基准。负向和正向两列分别代表水平边的左段、右段或垂直边的上段、下段。各位置沿法线向插画内部为正，首个偏移列是底边减去两段框线的均值。测量方法见[实卡核对](../VALIDATION.md)中的「连接箭头底边」。

## 灵摆刻度

- [整框检查](frame-checks.csv)中 223–228 分别以 Edge 和 Skia 渲染。按整框通光区移除底纸相应部分再叠加 235 罩层，与整框直接渲染结果比较 RGBA 四通道。红蓝刻度的几何中线都位于整卡 y = 1355，高光中心位于 y = 1354。

## 卡背厂标、注册标记与商标小字

- [KONAMI](../index.html#asset-409) 和 [®](../index.html#asset-413) 以同一张 600 ppi 扫描中的六张 OCG 卡背为样本。分别拟合裁切外沿，校正倾斜，再用长直笔画和字面上下沿对齐。以共同边缘拟合直线、三次贝塞尔曲线和同心圆，不沿着网点、旋纹亮斑或纸边偏移描图。
- 两件均为独立的品牌图形，沿用原画布和落点。KONAMI 的平顶字母高 46 px，O 在上下各多出 1 px。® 的外径取 26.75 px，环宽取 2.25 px。图案边界和对应项目原图的差值见 [positions.csv](positions.csv)。
- [OCG 合成卡背](../index.html#asset-116) 保留项目原有的无注册标记组合。[Rush Duel 合成卡背](../index.html#asset-363) 包含两件标记。可组合卡背仍可分别开关两件标记。
- [OCG 徽标](../index.html#asset-410) 的 TM 使用思源黑体常规，局部字框为 (427, 212, 25, 15)，包含白描边。[TCG 徽标](../index.html#asset-411) 使用思源黑体粗体，局部字框为 (403, 128, 30, 16)，不加描边。每组两字共用字号、基线和缩放，M 只沿水平方向移动。点击「TM」可放大核对。

## 属性球取样

- [第 11 期图层](orb-sources.csv)记录 14 份 PSD 的 126 个图层引用。以简中图案为主，光与神共用一件金色底纹。地有两个像素版本，统一参考简中。以智能对象和项目 PNG 核对纹理位置。魔法的蓝白带和陷阱的红蓝带以连续曲线控制开口、转折和末端。其余属性分别处理反光轮廓、暗部和柔光，未加入印刷网点。OCG、二期、Rush Duel 在制作时共用 8 件球面，按各自画布输出独立文件。Rush Duel 有单独的黑圈与左上高光。
- [球面检查](orb-checks.csv)在各通道 0–255 的 RGB 空间取绝对差的平均值。OCG 把简中 PSD 球底缩放到 128 px，取半径 61 px 内的区域，对项目图的白字和高亮区域做 2 px 扩张后排除。Rush Duel 对照简中 RD 版模，直接比较 186 px 球面半径 82 px 内的底图，含反光。光、神的 SVG 采用同一金色球面，检查时各自用对应的 PSD 图层合成反光后取样。数值用于发现形状和颜色的偏差，扫描用色和印刷网点未作为目标。主字的白色渐变按各属性在版模和扫描图中的明暗关系调节。
- [九字放大对照](../preview/rd-font.png)去除了阴影与半透明。字形表中的自由对齐误差是把字体轮廓单独缩放、平移拟合后，从 PSD 白字形状采样点到字体轮廓密集采样点的距离，单位为 186 px 画布上的像素。实际 SVG 保留整数排版。字面的交并比和覆盖面积按整数排版、4 倍分辨率、无阴影的透明度覆盖量计算。
- [RD 扫描核对](rd-scan-checks.csv)覆盖 8 种属性和 10 张卡。分别将两套主字轮廓对准球心附近的实卡字面，在 ±10 px、横纵 95%–105% 和高斯模糊 0.72–2.2 px 范围内配准。对局部灰度和字面蒙版做高通处理后取归一化相关系数，越高表示局部笔画分布越接近。此项用于核对笔画，配准量不会写入排版。神未取得对应扫描，主字按 RD 简中 PSD 比对，透色沿用光的设置。
- [渐变检查](gradients.csv)按渐变类型和色标内容合并。属性球的色标取 1024 个横向采样点，在中灰背景上核对两种引擎的插值。表中记录色标插值误差，球面外观另见[球面放大对照](../preview/attribute-faces.png)。
