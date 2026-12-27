# PocketLab on Windows · 0.7.1

## Install or update

1. Save your notebooks, export any unsaved phone drafts and stop PocketLab with Ctrl+C. Back up the workspace before installing a preview build.
2. Run the unsigned x64 installer. Select **Update** if you have an existing managed installation. The installer uses the current Windows account under `%LOCALAPPDATA%\Programs\PocketLab`. The installation folder contains all the tools in this guide.
3. Allow internet access for Python and packages. GPU wheels can take several GB. Setup does not install graphics drivers, Ollama, model weights or container engines.
4. Start PocketLab from its shortcut. Keep the console open. If needed open http://127.0.0.1:8765 and press Ctrl+Shift+R.

**Repair** reinstalls bundled requirements and checks each selected environment. It may change packages you added. **Uninstall** removes the managed app and its server, CPU, CUDA and DirectML environments. It keeps the workspace, settings, separately restored environments, pairing state and caches. Revoke phone access first if you do not want it to return after reinstallation.

## Pick a runtime

Click the runtime status at the top. One Python process runs your notebook cells. Switching clears Python variables. Rerun the relevant cells to refresh outputs. If a new worker fails its initial check, the old one remains active. Use **Runtime → Restart Python** to stop a running job.

| Runtime | Setup behavior |
| --- | --- |
| CPU | Installs a separate Python 3.11 environment with PyTorch CPU, the scientific stack and OpenML. |
| NVIDIA CUDA | Uses `nvidia-smi` to identify adapters. This build selects the PyTorch 2.11.0 cu128 wheel on driver branches 572 or newer, cu126 on 561–571. Older or unreadable drivers skip automatic CUDA installation. These are conservative installer choices, not hardware guarantees. |
| DirectML | Uses the existing PyTorch 2.4.1 and torch-directml pairing. Setup checks Windows for AMD or Intel adapters, preserves existing managed DirectML runtimes and prefers a Radeon RX for a new installation. |
| Project | Appears after restoring or selecting a compatible Python environment. |
| Container | Appears after registering a local Docker or Podman image. This preview uses a CPU worker. |

Look at `Setup.log` if an optional environment fails. Update the display driver if necessary, confirm that nvidia-smi runs in a terminal and repeat setup. The installer leaves custom interpreter paths alone. In runtimes.json you may set cuda_adapter and directml_adapter to the appropriate zero-based indexes. DirectML and CUDA can enumerate adapters in different orders. If needed add the Boolean setting `"install_directml": true` before rerunning Update. Close the app before editing settings.

Use the supplied device variable when placing tensors and models. The CUDA worker checks the device, synchronizes the matrix multiplication and validates the result. Seeing a GPU name alone does not prove that a notebook used CUDA.

```python
import torch
x = torch.tensor([[1., 2.], [3., 4.]]).to(device)
y = x @ x
print(y.device, y.cpu().tolist())
```

The panel polls system memory and CPU load while open. NVIDIA readings include VRAM, utilization, driver and temperature where reported. On other systems, PocketLab requests Windows GPU engine and dedicated memory counters. These are system readings. Brief operations can finish between samples. On mixed machines, NVIDIA telemetry is preferred when present.

## Verify an RTX computer

1. With other GPU jobs and models unloaded, open **Start → PocketLab → Verify RTX**. This launches Verify-RTX.bat. The test uses the managed CUDA interpreter and fails if it runs on CPU. Review the console for errors before using any report.
2. A successful run writes `workspace\RTX-check.json` with the adapter, versions, expected product and seven timed trials. Check the file timestamp. A failed retry does not replace an earlier result. No report is submitted anywhere.
3. Start PocketLab and select **NVIDIA CUDA**. Choose **Insert device test**, then run the new cell. Check for the name of the expected GPU and the correct result on cuda.
4. Pair your phone and repeat **Insert device test** from the phone. Save the notebook to the PC. Record the real result if you intend to demonstrate hardware support. Keep the QR code and network identifiers out of screenshots. Revoke pairing and remove your files before returning a borrowed machine.

## Connect Android

Use a private LAN with the phone and PC on the same network. Select **Pair phone**, choose the PC address and display the one-time QR. Scan it in PocketLab. The code expires in two minutes and closes when the dialog closes. Pairing replaces the current phone. Never send the QR to another person.

The PC serves the editor over an authenticated TLS connection on TCP 8766. The Android app pins the certificate fingerprint from the QR and uses Android Keystore to protect the saved token. Keep the desktop service on loopback. Avoid port forwarding. A paired phone can execute Python with your Windows permissions. The notebook process has access to your files. There is no multi-user isolation.

Phone and desktop share variables, but each has its own draft. Use **File → Save to PC** and **Open from PC** to exchange notebooks. Avoid concurrent edits. Log out on Android or select **Forget phone and stop Wi-Fi** on the PC. If a phone is offline or lost, revoke it on the PC. Revocation does not cancel already running code.

## Local AI

Install [Ollama for Windows](https://ollama.com/download/windows) separately on the PC. PocketLab connects to its local port 11434. To enforce local-only mode, quit the Ollama tray application and open **Start → PocketLab → Launch Local AI**. Keep that terminal open. PocketLab does not bundle models or a model server.

### Chat with a notebook

1. Choose **Assistant**. The dot by the model name shows whether the local service responded. If it is offline, start the service on the PC and press **Refresh models**.
2. In **Models**, enter a model name such as `qwen2.5-coder:0.5b`, then choose **Pull** and confirm. The PC contacts the model registry. Check the licence and download size first. Press **Stop** to interrupt the pull. Request the same tag again to resume when supported.
3. Choose **Chat** or **Use model**. The model selector also switches models. Expand the panel using the diagonal arrows to read longer replies beside the notebook. A paired phone uses a full-width view.
4. Ask a question. Use Enter to send on desktop or Shift+Enter for a line break. On the Android companion, Enter adds a line and the arrow sends. The spark beside a cell prepares an explanation request. Review the question before sending.
5. Use **Copy** for a code block or **Copy reply** for the entire response. **Insert cell** is available for complete Python blocks. Review the new cell and run it yourself. A model can make mistakes and generated code can access files on the PC.

### Control what the assistant sees

Notebook context is optional. Open **Preview** to review the exact attachment before sending. Selected cells use the first 12,000 characters. **Cell + output** adds the last 4,000 characters of text output. **Notebook code** uses up to 16,000 characters from code cells. Image output is omitted. Remove any secrets first. After a successful reply the attachment resets to **No context**.

PocketLab sends up to three earlier exchanges, each message limited to 2,500 characters. Earlier answers may quote a previous attachment. Switching models or services starts a separate conversation while keeping earlier messages visible. **New chat**, opening a different notebook or reloading clears the chat in this tab. The server may keep the last response in memory until a new job starts or the PC app closes. Phone and desktop chats are separate.

### Memory and response length

Open the sliders in **Assistant** to change temperature, reply limit or how long Ollama keeps the model loaded. Settings last until reload. For a small GPU, choose **Unload immediately** or use **Models → Unload** before a notebook GPU task. Unloading keeps the weights on disk. **Delete** removes an installed model after confirmation. Pull and delete are desktop controls.

The Models view shows size, quantization, loaded status, context length and VRAM when Ollama provides the readings. Notebook runtime selection is independent of Ollama device placement. The app serializes its chat requests, prevents overlapping chat and GPU cell execution, and warns when a reported GPU has less than 1 GiB free. Other processes can still consume memory. Cancellation can take a moment.

### Using your existing Android companion

The updated PC serves both layouts. Reopen the connected Android 0.4.0 preview after restarting the PC app. No APK change is required for this interface. If a connection has expired, pair again from the PC.

### Optional inference servers

For a separately deployed TensorRT-LLM or NVIDIA NIM server, choose it in **Assistant settings** and refresh models. The client calls the local v1 models and chat completions endpoints. Both default to 127.0.0.1 port 8000. Use a different port for one service if running both. Set POCKETLAB_TRT_PORT or POCKETLAB_NIM_PORT before launching Start.bat. For authenticated deployments, set POCKETLAB_TRT_KEY or POCKETLAB_NIM_KEY in the server environment. Notebook processes inherit the PC account's permissions. Keep secrets away from untrusted notebooks.

These providers supply their own models and hardware dependencies. The app does not deploy them. Ollama reports decode tokens per second. Other providers show end-to-end completion tokens per second when usage is returned.

## Bring in a Workbench project

1. Make a ZIP of the project containing .project/spec.yaml. Exclude private data, weights and large datasets. Use a ZIP of at most 32 MiB, with up to 60 notebooks and at most 8 MiB per notebook. One enclosing project folder is supported.
2. On the desktop choose **Projects → Review project ZIP**. Inspect the base image, notebook paths, simple Python package specifications, apt package names and entries requiring manual review. Review alone writes no project files.
3. Choose **Import copies**. Files in workspace/imports include manifest.json and requirements.review.txt. Open the fresh copies under **File → Open from PC**. Only v4 code and Markdown source are preserved. User-defined metadata and outputs are dropped.
4. Review the original configuration separately. The importer omits datasets, models, arbitrary paths, secrets, environment variables, application commands and scripts. It does not build the original container or run installers. Complex requirements and YAML aliases require manual review. Treat all imported code as untrusted.

## Reproduce a Python environment

Click **Projects → Export environment lock**. The JSON lists the Python minor version, platform, architecture and installed package versions. It contains no notebook content. From the installed directory in Command Prompt, run these commands with your own path and environment name.

```bat
Project.bat restore "C:\Research\Signal lab.pocketlab.json" signals
Project.bat select signals cpu
```

Restore creates a new directory under environments, installs exact versions, runs a dependency check, compares the version list and checks PyTorch before registering the runtime. Select **Project** to switch. Use select to switch back to a previously restored environment with cpu, cuda or gpu (DirectML). Use a new name if an incomplete environment already exists. Installation needs compatible published packages. Only use locks you trust. Most packages require wheels. OpenML's liac-arff 2.5.0 is built from source. This is a version lock, not a byte-for-byte archive. OS libraries, drivers, datasets, wheel hashes, local edits and private indexes are outside the lock.

## Optional local containers

Install Docker Desktop or Podman with Linux container support and start the engine. From the installation directory, build and register a trusted local image. You may substitute podman in both commands.

```bat
docker build -f Containerfile -t pocketlab-python:local .
Project.bat container docker pocketlab-python:local
```

The image build requires internet. Use the supplied .dockerignore to keep workspace files outside the build context. Select **Container** in the runtime panel. The worker uses an existing image with Python, NumPy and Matplotlib, no network and a writable workspace mount. Extra packages must be included at build time. This option does not pass the host GPU into the container. Avoid running untrusted code or images.

## Optional SSH workstation

Start PocketLab on a trusted workstation with an existing SSH server. On the client, stop any local instance, run Remote.bat and enter the SSH destination. Confirm the host fingerprint independently. Leave the terminal open. In a separate browser profile, visit http://127.0.0.1:8765 after the tunnel connects. A separate profile keeps local and remote drafts apart. Close the browser tab and press Ctrl+C in the SSH terminal to disconnect. The workstation keeps serving until you stop it there. Use no public HTTP listener.
