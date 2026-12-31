# PocketLab
PocketLab is a software that allows you to run your own Python notebook runtime on your local Windows machine and provides an android application to monitor the activity. 

# From the Developer
Hello there to anyone that reads this, I developed PocketLab for my personal usage. As someone who does a lot of experiments that last a long time...I sometimes walk around my home doing other things and as such it becomes a hassle for me to walk back to my monitor repeatedly to check if my experiments failed, ran into a bug, or is having some other issues. Due to these reasons I developed PocketLab which has a windows and an apk version which go hand in hand. You can run the windows version and complete the setup, it should automatically detect the GPU be it Nvidia or AMD. I personally have tested it for RTX 3050 and AMD Radeon 7600 although I have not configured it yet for ROCm as for the RX7600, directML is the only viable option. It should run fine but expect some issues during tensor or matmul calculations cause I have personally faced it while diagonal approximation of Fisher Information Matrix.

**Desktop 0.7.1 · Android 0.4.0 preview**

[Windows guide](desktop/Windows-Guide.md) · [Android setup](PocketLabAndroid/Setup.md) · [Validation and limitations](docs/VALIDATION.md) · [Licence](LICENSING.md)

![Damped oscillator drawn by a live PocketLab CPU notebook with system readings](docs/notebook.png)

## First run

1. On Windows x64 first run the PocketLab-Setup-0.7.1.exe. To build it from source you can follow [the build instructions](desktop/README.md). Save the notebook, then close the app before choosing to update. The initial setup needs an internet access to download the libraries and to set the venv.
2. Open PocketLab and then click on **Run all**. The sample uses NumPy and Matplotlib to plot a damped oscillator. You can then click on runtime settings and memory readings which are on the right or behind the status button when on a small screen.
3. To check an accelerator first select **NVIDIA CUDA** or **DirectML** and then on **Insert device test** and then run that cell. 
4. For optional AI assistance you need to install Ollama separately.
5. Quit any running tray instance and use **Start → PocketLab → Launch Local AI** for local-only mode. Under **Assistant → Models** you can download a model or pick one which is already installed. Check the selected context length before sending a question.
6. For Android access, install the preview APK or [build your own](PocketLabAndroid/README.md). Use **Pair phone** on a trusted private network. Save the current notebook to the PC and use **File → Open from PC** on Android. Both devices share variables. Editor drafts remain separate.

Important Notes:
1. Switching runtimes clears the variables.
2. Installing a GPU runtime alone does not move CPU code to a GPU.
3. **Only pair a device you trust** as the phone can execute Python with your Windows account's permissions. Keep QR codes private and review all the code before running it.
4. Replacing a pairing revokes the earlier token. Alternatively you can use **Forget phone and stop Wi-Fi** to revoke access at any time.

## Work with a local model
1. Chat panel: Opens next to the notebook. Furthermore, you can use the diagonal arrows to give it more room but in a paired phone, the same controls are shown at full width.
2. Models: You can switch models with the model selector. The "Models" panel shows installed weights, loaded status, and reported VRAM. While on desktop, you can also download and delete models.
3. Code context: Choose exactly which code to attach and you can also preview it before sending.
4. Responses: Answers stream in and you can stop generation, copy formatted code, or insert it as a Python cell for manual review.
5. Settings: You can adjust temperature, reply length and how long a model stays loaded.
6. Optional clients: Local clients for TensorRT-LLM and NVIDIA NIM are still available.

See the [local AI guide](desktop/Windows-Guide.md#local-ai) for setup and chat privacy. No models ship with the app.

## Review an AI Workbench archive
Select **Projects → Review project ZIP**. PocketLab looks for `.project/spec.yaml` then identifies the base image and lists requirements, notebooks and items that need manual review. Choose **Import copies** to bring supported notebook source into the PC library. This is a partial migration and the original container, startup hooks, credentials, datasets and models may stay outside PocketLab.

![Workbench project preview listing Python dependencies and a startup hook for manual review](docs/projects.png)

Export the active runtime's package versions and restore them as a separate project on a compatible system. The [Windows guide](desktop/Windows-Guide.md) includes the environment, container and SSH commands.

## Mobile workspace

<p align="center"><a href="docs/phone-demo.mp4"><img src="docs/phone-demo.png" width="320" alt="Play the phone demo: a DirectML device test on an AMD Radeon RX 7600, run from PocketLab on Android"></a></p>

**[Watch the phone demo](docs/phone-demo.mp4)** (3 min 42 s, no sound). The video was recorded on my Moto G45 5G and it shows a chat with a local model, a switch from CPU to DirectML and a device test on an AMD Radeon RX 7600.

## How it runs

| Component | Responsibility |
| --- | --- |
| Desktop server | Serves the editor on loopback, stores notebooks with revision checks and coordinates one Python worker. |
| Python worker | Keeps variables alive, executes cells, returns text and plots, and checks a selected GPU before the switch completes. |
| Phone listener | Opens on a selected private interface. Exchanges a short-lived QR secret for a revocable token. |
| Model client | Talks to local HTTP services. No API key or model weights ship with the application. |
| Project tools | Review Workbench archives, capture package versions and register a project environment or a local container. |

**Tested hardware:** the CUDA runtime has been tested on an NVIDIA GeForce RTX 3050 laptop with the Android app, and DirectML on a desktop AMD Radeon RX 7600. Other GPUs have not been tested.

PocketLab is an independent project with no NVIDIA or AMD affiliations or endorsement. The supported workflows and remaining hardware checks are listed in [Validation](docs/VALIDATION.md). PocketLab is released under the [GPL version 3](LICENSE). See [licensing](LICENSING.md) for third-party notices.

## Development credits

Md Sakir Ahmed created and leads PocketLab. OpenAI’s ChatGPT (Codex) was used for coding and debugging assistance.
