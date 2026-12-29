# PocketLab

PocketLab is a local Python notebook workspace with an Android companion. Run a cell on your PC, inspect the result from your phone and ask a local model about the code. The notebook works without a cloud account.

**Desktop 0.7.1 · Android 0.4.0 preview**

[Windows guide](desktop/Windows-Guide.md) · [Android setup](PocketLabAndroid/Setup.md) · [Validation and limitations](docs/VALIDATION.md) · [Licence](LICENSING.md)

![Damped oscillator drawn by a live PocketLab CPU notebook with system readings](docs/notebook.png)

## First run

1. On Windows x64, run PocketLab-Setup-0.7.1.exe. To build it from source, follow [the build instructions](desktop/README.md). Close any running copy and save your notebooks before choosing Update. Initial setup needs internet access.
2. Open PocketLab and click **Run all**. The sample uses NumPy and Matplotlib to plot a damped oscillator. Runtime settings and memory readings are on the right or behind the status button on a small screen.
3. To check an accelerator, select **NVIDIA CUDA** or **DirectML**, then **Insert device test** and run that cell. Switching runtimes clears variables. Pass the supplied `device` variable to PyTorch. Installing a GPU runtime alone does not move CPU code to a GPU.
4. For optional AI assistance, install Ollama separately. Quit any running tray instance and use **Start → PocketLab → Launch Local AI** for local-only mode. Under **Assistant → Models**, download a model or pick one already installed. Check the selected context before sending a question.
5. For Android access, install the preview APK or [build your own](PocketLabAndroid/README.md). Use **Pair phone** on a trusted private network. Save the current notebook to the PC and use **File → Open from PC** on Android. Both devices share variables. Editor drafts remain separate.

**Only pair a device you trust.** The phone can execute Python with your Windows account's permissions. Keep QR codes private, review all code before running it and do not expose the server to the public internet. Replacing a pairing revokes the earlier token. Use **Forget phone and stop Wi-Fi** to revoke access at any time.

## Work with a local model

Open **Assistant → Chat** beside the notebook. Use the diagonal arrows for more room. A paired phone shows the same chat controls at full width. The model selector switches models, and **Models** lists installed weights, loaded status and reported VRAM. You can download and delete models from the desktop.

Choose exactly which code to attach and preview it before sending. Stream an answer, stop generation, copy formatted code or insert a Python cell for manual review. Adjust temperature, reply length and how long a model stays loaded under **Assistant settings**. Optional local clients for TensorRT-LLM and NVIDIA NIM remain available.

See the [local AI guide](desktop/Windows-Guide.md#local-ai) for setup and chat privacy. No models ship with the app.

## Review an AI Workbench archive


Select **Projects → Review project ZIP**. PocketLab looks for `.project/spec.yaml`, identifies the base image and lists requirements, notebooks and items that need manual review. Choose **Import copies** to bring supported notebook source into the PC library. This is a partial migration. The original container, startup hooks, credentials, datasets and models stay outside PocketLab.

![Workbench project preview listing Python dependencies and a startup hook for manual review](docs/projects.png)

Export the active runtime's package versions and restore them as a separate project on a compatible system. The [Windows guide](desktop/Windows-Guide.md) includes the environment, container and SSH commands.

## Mobile workspace

<p align="center"><a href="docs/phone-demo.mp4"><img src="docs/phone-demo.png" width="320" alt="Play the phone demo: a DirectML device test on an AMD Radeon RX 7600, run from PocketLab on Android"></a></p>

**[Watch the phone demo](docs/phone-demo.mp4)** (3 min 42 s, no sound). On a Moto G45 5G, it shows a chat with a local model, a switch from CPU to DirectML and a device test on an AMD Radeon RX 7600. The model suggests CUDA code for this AMD card, so review generated code before running it. The companion adds QR scanning, token storage, reconnection, coding keys and optional job notifications. The desktop update keeps the Android 0.4.0 transport. See the validation notes for the scope of hardware tests.

## How it runs

| Component | Responsibility |
| --- | --- |
| Desktop server | Serves the editor on loopback, stores notebooks with revision checks and coordinates one Python worker. |
| Python worker | Keeps variables alive, executes cells, returns text and plots, and checks a selected GPU before the switch completes. |
| Phone listener | Opens on a selected private interface. Exchanges a short-lived QR secret for a revocable token. |
| Model client | Talks to local HTTP services. No API key or model weights ship with the application. |
| Project tools | Review Workbench archives, capture package versions and register a project environment or a local container. |

**Tested hardware:** the CUDA runtime has been tested on an NVIDIA GeForce RTX 3050 laptop with the Android app, and DirectML on a desktop AMD Radeon RX 7600. Other GPUs have not been tested.

PocketLab is an independent project with no NVIDIA affiliation or endorsement. The supported workflows and remaining hardware checks are listed in [Validation](docs/VALIDATION.md). PocketLab is released under the [GPL version 3](LICENSE). See [licensing](LICENSING.md) for third-party notices.

## Development credits

Md Sakir Ahmed created and leads PocketLab. OpenAI’s ChatGPT (Codex) assisted with coding, debugging, and documentation.
