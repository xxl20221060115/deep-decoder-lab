# Deep Decoder · 交互式单图去噪实验

[打开实验室](https://xxl20221060115.github.io/deep-decoder-lab/)　 [查看高噪声反例](https://xxl20221060115.github.io/deep-decoder-lab/?n=astronaut&k=64&s=85&r=17&t=500&x=57&y=27&z=1&l=1#lab)　 [观看 60 秒短片](https://xxl20221060115.github.io/deep-decoder-lab/film.mp4)

![首页对照](poster.jpg)

本文档以下为实验说明。在线版本按样图、噪声和种子合并帧带，使用仓库根目录的静态文件。下载 [research.zip](research.zip) 后解压，即可获得按以下结构组织的训练脚本、数据、运行记录和分析脚本。先运行训练与分析再重制短片或检查原始帧文件。

## 用两分钟复查关键结论

1. 首图拖动竖线，观察头盔边缘。进入实验台选宇航员、σ=85、k=64、种子17。定位峰值后回到终点，对照曲线与训练误差的方向。
2. 调整方法动画中的通道权重。双线性与最近邻的切换改变空间结构。下方消融给出了真正训练后的结果。
3. 点击汇总表数字回看相同噪声与宽度。展开留出表点击图名，可跳到全像素训练中与选型对应的时刻。不同配置之间共享原图与同种子的噪声。
4. 选择小猫，检查相同缺失面积下的随机散点和中央空洞。播放 60 秒短片复习各实验。

## 实验与文件

- 原论文 [Heckel 与 Hand，ICLR 2019](https://arxiv.org/abs/1810.03982)，[作者仓库](https://github.com/reinhardh/supplement_deep_decoder)。按第 3 节结构独立实现。主实验为缩小分辨率后的设计，不逐项复刻原表。
- 一次拟合以图名、k、σ、种子、任务、边长标识。输入是固定的均匀随机张量。六层 1×1 无偏置矩阵、前五层 2 倍上采样、ReLU、BatchNorm2d，最后线性读出及 Sigmoid。单图训练，Adam 默认动量，学习率 0.01，1,200 步。网络输入及权重分别按运行种子顺序初始化，不同 k 的初值形状不同。GPU 的插值反传可能导致独立重跑有波动。
- 主实验 108 次，另有留出 108 次、修补 12 次、最近邻 4 次和高分辨率 2 次。共 234 × 1200 = 280800 次参数更新。主实验含 2916 张 8 位重建帧。GPU 为 RTX 5050 Laptop，训练环境 PyTorch 2.11.0+cu128、NumPy 2.5.2、Pillow 12.3.0。形状为 H×W×3，灰度图复制到三通道，RGB 独立加噪。相同种子在不同图片间也复用噪声场。
- assets/history.csv 是非留出拟合在 27 个时刻的步数、原图 PSNR 和对观测的训练 MSE。修补时仅在缺失区报告 PSNR。quarter 为精确随机 25%，hole 为中央 25%，dots 为独立伯努利缺失率 50% 的扩展试验。nearest 为其他设置不变的最近邻版本。
- assets/scores.csv 为主实验逐次终值，输入 PSNR 用未截断观测，Gaussian 基线为空间标准差 1、反射边界、输出截断，高斯核未调优。SSIM 采用 8 位输出除以 255 与参考值比较，scikit-image 默认 7×7 方窗，分通道平均。不同于用浮点输出算的 PSNR。
- assets/validation.csv 为另 108 次遮住 1638 个位置拟合的训练和验证 MSE。每次都先用独立随机流 seed+1000 生成空间掩膜，所有宽度共享。validation 的第二列数值指标是留出 MSE，不使用干净 PSNR 决策。assets/selection.csv 用 81 个候选里该误差最小的宽度与步数索引对应全像素运行，与 k=32、1200 步和事后干净图最优值比较。未宣称与单次拟合计算预算相同。
- assets/data.js 供前端读取。其余按运行命名的 JS 内为 Base64 编码的无损 WebP 帧带，原图脚本内为 PNG。与网页一起离线运行时，浏览器可以安全地在 Canvas 读取像素。动画实时计算，见 app.js 的 grid()。影片及原创合成伴奏由 research/film.py 生成。原始样图位于 research/input。
- [scikit-image 0.26.0](https://scikit-image.org/docs/stable/api/skimage.data.html) 的 astronaut 来自 NASA 公有领域，chelsea、camera、coffee 的摄影者分别为 Stefan van der Walt、Lav Varshney、Rachel Michetti，均为 CC0。摄影作品不表示对本项目的认可。

## 从头重建

Python 3.12 或 3.13，新建环境后安装适合设备的 PyTorch，再安装 numpy、Pillow、scipy、scikit-image。分析环境使用 scikit-image 0.26.0、SciPy 1.18.1。先在副本中复跑，避免覆盖随附结果。

    python research/train.py --one
    python research/train.py
    python research/analyze.py
    python research/film.py
    python research/check.py

首条只跑一次作为检查。训练脚本跳过已生成的 npz，训练缓存不随网页分发。更改实验参数时请另用空结果目录。仅重制视频无需训练，默认调用 PATH 内的 FFmpeg（需支持 libx264），或设置环境变量 FFMPEG 为可执行文件路径。默认使用 Windows 微软雅黑，其他系统请在 film.py 的 face() 更换本地中文字体。网页可直接发布至 GitHub Pages 仓库根目录。
