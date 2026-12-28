# Release checks · 0.7.1

## Assistant update

| Area | Verified here |
| --- | --- |
| Local model | A local Ollama 0.40.26 server ran Qwen2.5-Coder 0.5B on a Linux CPU. Chat streamed real output. The client received generation metrics. The adapter completed a pull of the existing tag with model data already present. |
| Notebook | Chromium ran the signal example, previewed selected context, copied Python, cancelled insertion, then confirmed it. The new cell had no result until Run. The reviewed cell printed the first five signal samples. A follow-up included recent chat and no new notebook attachment. Replacing the notebook cleared the context. |
| Models and settings | Tested temperature, reply limit, immediate unload, manual unload, stopping a reply, a fresh chat, filtering and switching to a second tag for the same weights. Tested cancellation and confirmation of deletion against that disposable tag. |
| Mobile layout | A second Chromium session used the phone handler and a test-only loopback TLS pairing to send a question and receive an actual model reply. Checked mobile layouts at 320, 390 and 744 CSS pixels. Only the desktop showed download and delete. |
| Other states | Exercised a disconnected server. Used fixtures for an empty inventory, partial download progress, interrupted replies, literal markup, code language handling, low memory and phone permissions. |
| Package | Built with NSIS 3.11. An archive test and byte comparisons passed for 34 payload files. JavaScript parsed separately and as the single script served to the Android companion. |

Run the unsigned installer on Windows x64 to verify Update on an existing installation. The build machine did not have Windows, a physical Android phone or a GPU. See the owner's hardware tests below for what has since been run on real devices. The CPU, CUDA, DirectML and Android runtime implementations are unchanged. Prior hardware results do not certify this build.

A test alias ending in `:local` appeared in the Ollama list but resolved to `:latest` on the server during model lookup. Use an ordinary tag, such as `qwen2.5-coder:0.5b`. Model output can contain incorrect variable names or calculations. Check every proposed cell before running it.

## Hardware demo

A [screen recording](phone-demo.mp4) from 28 December 2026 shows the Android app on a Moto G45 5G (Android 15) connected to a Windows PC with an AMD Radeon RX 7600.

| Area | Shown in the recording |
| --- | --- |
| Assistant | Streamed replies from `qwen3.5:4b` through Ollama at about 72 tokens per second, with 2.94 GiB of VRAM reported. One reply stopped at the 1,024-token limit and the app explained why. |
| Runtime switch | Changed from CPU to DirectML. The matrix check passed on the RX 7600. |
| Device test | 50 timed products on `privateuseone:0`, median 3.364 ms per product. All 16 reference values matched. |

The model wrote CUDA code for the AMD card, which correctly reported that CUDA was not available. The recording does not cover pairing, QR scanning, reconnection, notifications, USB, installer Update or Repair, or any NVIDIA GPU. The status bar is cropped and the Windows username is covered.

## RTX 3050 laptop

The owner tested the CUDA runtime on a laptop with an NVIDIA GeForce RTX 3050, together with the Android app on a phone. This is an owner-reported result. The PocketLab version, driver version and timings were not recorded here, and it is separate from the screen recording above. To produce a report with timings, use the hardware check below.

## Automated tests

From the repository root, run the following in a clean Python environment.

```sh
python -m pip install -r desktop/PocketLab/requirements.txt zxing-cpp
python -m unittest discover -s tests -v
```

All 14 tests passed on Linux with Python 3.12 and QR decoding enabled. The tests use temporary files and a loopback adapter override. The released server permits only private LAN addresses for pairing.

## Earlier checks from 0.7.0


| Area | What was exercised | What remains |
| --- | --- | --- |
| Python | Linux CPU worker ran under Python 3.11.18 with torch 2.4.1+cpu, NumPy 1.26.4, PyArrow 17.0.0 and OpenML 0.15.2. The editor executed the sample and rendered the plot. | A Windows installation run. |
| Windows | NSIS 3.11 compiled the unsigned installer. An archive test passed. Extracted payload files matched their sources. Windows x64 Python 3.11 dependency resolution succeeded separately for CPU, DirectML, cu126 and cu128. | Install, Update, Repair and Uninstall need a Windows PC. |
| NVIDIA | Tested parser fixtures, driver-branch selection, unavailable readings and no-CUDA failure. Switching to a missing runtime preserved the original worker. | The owner has since tested CUDA on an RTX 3050 laptop, as noted above. A saved report with timings and tests on other NVIDIA GPUs remain. |
| AMD | Preserved DirectML's separate interpreter and existing adapter index during an update. | An RX 7600 passed in the 0.7.1 hardware demo above. Other Radeon cards remain untested. |
| Android | Compiled Kotlin and checked SDK 35 manifest, APK alignment, packaged assets, and v2 and v3 signatures. Decoded a QR on Linux and exercised the TLS protocol over loopback. A paired browser ran a cell against the desktop's 500-sample array. | Physical phone camera, Wi-Fi, WebView bridge, Keystore, notifications, reconnect and USB. |
| Ollama | A real local Qwen2.5-Coder 0.5B model was pulled, listed, queried with selected code and unloaded. The assistant returned Python and timing data. Inserting a suggestion produced no output until Run. | Check behavior with your larger models, device placement and memory pressure. |
| Workbench | Reviewed a synthetic Workbench-format ZIP, imported clean v4 notebook copies, ignored scripts and stripped outputs. Tested rejection of parent paths and YAML aliases. | Test representative real repositories and reconstruct other environment settings manually. |
| Environment lock | Created and restored an isolated Linux Python 3.11 environment. All 50 package versions matched. The restored worker passed the tensor check. | Reproduction across different platforms or drivers is outside the version lock. |
| Optional services | TensorRT-LLM and NIM client requests were tested against local API fixtures. The Docker and Podman command builders were checked. | Real model servers, container engines and a separate SSH workstation were not available. |

The 63-second walkthrough shows the running Linux CPU editor, local inference, a sample archive and a paired mobile browser. It is edited for pacing. It contains no simulated GPU readings or hardware benchmark claims.

## Reproducible hardware check

On Windows, open **Start → PocketLab → Verify RTX**. For an equivalent CPU check, from the install directory run the following in Command Prompt.

```bat
.venv-cpu\Scripts\python.exe verify.py cpu
.venv-gpu\Scripts\python.exe verify.py gpu
.venv-cuda\Scripts\python.exe verify.py cuda
```

Only run the commands for installed runtimes. The test verifies a known 2×2 matrix product on the requested device, then runs two warmups and seven timed 512×512 float32 products with a fixed seed of 41. Timings include a 4×4 result readback and CUDA synchronization where applicable. The sample is compared with a double-precision CPU reference. The report includes each time and the median. Use the [CPU example](cpu-example.json) to check the format. Its values describe this build host only.

For the phone test, use **Insert device test** after selecting CUDA. Capture the adapter name, device and result. Save and reopen the notebook on the desktop. Confirm that the old phone loses access after revocation. Record a separate hardware demo only after these checks pass.

## Technical references

- [PyTorch wheel and version combinations](https://pytorch.org/get-started/previous-versions/)
- [NVIDIA System Management Interface](https://docs.nvidia.com/deploy/nvidia-smi/)
- [Workbench project specification](https://docs.nvidia.com/ai-workbench/concepts/understand-project-specification/) and [project files](https://docs.nvidia.com/ai-workbench/reference/projects/project-reference-overview/)
- [Ollama local-only settings](https://docs.ollama.com/faq), [chat](https://docs.ollama.com/api/chat) and [pull](https://docs.ollama.com/api/pull)
- [TensorRT-LLM serving](https://nvidia.github.io/TensorRT-LLM/commands/trtllm-serve.html) and [NIM API](https://docs.nvidia.com/nim/large-language-models/latest/api-reference.html)
