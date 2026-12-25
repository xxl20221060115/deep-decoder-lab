# Deep Decoder · Single-image denoising lab

[Open the interactive lab](https://xxl20221060115.github.io/deep-decoder-lab/) · [Replay the peak at step 500](https://xxl20221060115.github.io/deep-decoder-lab/?n=astronaut&k=64&s=85&r=17&t=500&x=57&y=27&z=1&l=1#lab) · [Watch the 60-second film](https://xxl20221060115.github.io/deep-decoder-lab/film.mp4)

An independent course reproduction of [Deep Decoder: Concise Image Representations from Untrained Non-convolutional Networks](https://arxiv.org/abs/1810.03982), by Reinhard Heckel and Paul Hand, ICLR 2019. See the [authors’ implementation](https://github.com/reinhardh/supplement_deep_decoder) for the original experiments.

![Denoising experiment](poster.jpg)

## What changes when the network gets wider?

Each cell reports mean PSNR in dB over four images and three random seeds, measured at step 1,200. The results apply to synthetic Gaussian noise at 128 × 128. The 512 × 512 opening comparison is a separate experiment.

| Noise σ | Gaussian blur | k = 16 | k = 32 | k = 64 |
|---:|---:|---:|---:|---:|
| 15 | 26.04 | 23.88 | 26.04 | **27.22** |
| 50 | 22.69 | 22.73 | **23.39** | 22.98 |
| 85 | 19.65 | **21.23** | 20.23 | 19.10 |

The widest model leads in mild noise. The narrowest leads under heavy noise. To see why stopping time matters, choose Astronaut, σ = 85, k = 64 and seed 17. Select **Peak PSNR**, then **Final step**. Training error drops while PSNR falls from 19.19 to 18.22 dB. Expand the patch viewer and move the selection using the arrow keys.

## Reproduce the study

Open index.html in the full site download to explore saved results offline. The GitHub Pages edition combines three widths in each frame bundle. The offline assignment edition stores the same lossless frames separately. No server is required.

Download and extract [research.zip](research.zip) for the raw inputs, scripts and measurement logs. Use a fresh directory if you want to preserve the original results. Install Python 3.12 or 3.13, PyTorch for your platform, NumPy, Pillow, SciPy and scikit-image. The training run used PyTorch 2.11.0+cu128, NumPy 2.5.2 and Pillow 12.3.0 on an NVIDIA GeForce RTX 5050 Laptop GPU. Analysis used scikit-image 0.26.0 and SciPy 1.18.1. GPU interpolation gradients can introduce run-to-run differences.

    python research/train.py --one
    python research/train.py
    python research/analyze.py
    python research/check.py
    python research/film.py

The first command runs one fit. Training skips existing NPZ files in research/results. Analysis reconstructs the individual frame bundles and CSV files. The film renderer uses FFmpeg with libx264 and Windows Arial. Change face() to point to a local font on other platforms. It preserves the existing project soundtrack if assets/film.mp4 is available and otherwise renders a silent film. The FFMPEG environment variable can specify an executable path.

## Model and protocol

A fixed uniform random tensor feeds six bias-free 1 × 1 channel mixers, each followed by upsampling, ReLU and channel normalization. The last layer keeps the spatial resolution fixed. A final RGB projection and sigmoid produce the image. There are 6k² + 15k trainable parameters. Adam fits one observation at a time for 1,200 steps with a learning rate of 0.01.

Images are center-cropped and resized with Lanczos. Grayscale is replicated across RGB. Noise has standard deviation σ/255, independently drawn for each channel. The same seed reuses the same noise field across widths and images at a given resolution. The four images limit generalization.

The 234 fits comprise 108 denoising runs, 108 validation runs, 12 inpainting runs, four nearest-neighbor ablations and two higher-resolution examples. Each of the 108 primary runs contributes 27 recorded frames, for 2,916 frames in total.

## Data guide

- **scores.csv** contains full-precision input and output PSNR, the Gaussian baseline and SSIM. The baseline uses a one-pixel standard deviation with reflected boundaries and clipping after filtering. SSIM compares 8-bit reconstructions to the reference over 7 × 7 windows and averages RGB channels.
- **history.csv** contains checkpoint PSNR and training MSE for the 126 non-validation fits. Inpainting PSNR covers only missing sites. The quarter and hole masks hide exactly 4,096 sites each. The dots mask independently hides sites with probability 0.5.
- **validation.csv** contains training and held-out MSE. All widths use the same 1,638 hidden pixel locations drawn with seed + 1000. Selection uses only the noisy held-out observations.
- **selection.csv** compares each of 36 selected width and step combinations with the fixed baseline and the best recorded reference-based score. Each decision considers 81 candidates. Selection raises average PSNR by 0.70 dB over k = 32 at step 1,200, with 30 gains, five losses and one tie. It requires additional fitting.

## Image credits

[scikit-image 0.26.0](https://scikit-image.org/docs/stable/api/skimage.data.html) provides the images. Astronaut is a public-domain NASA image. Chelsea, Camera and Coffee were released under CC0 by Stefan van der Walt, Lav Varshney and Rachel Michetti, respectively.
