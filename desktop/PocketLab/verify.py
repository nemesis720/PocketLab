"""A small, deterministic, synchronised PyTorch smoke test for the selected backend."""
import json
import platform
from pathlib import Path
import statistics
import sys
import time


def check(mode, config=None, benchmark=False):
    import torch
    config = config or {}
    name = 'CPU'
    device = torch.device('cpu')
    if mode == 'cuda':
        if not torch.version.cuda or not torch.cuda.is_available():
            raise RuntimeError('CUDA unavailable. Check the NVIDIA driver and run Setup again. CPU is still available.')
        index = int(config.get('cuda_adapter', 0))
        if not 0 <= index < torch.cuda.device_count():
            raise RuntimeError('Invalid CUDA device index. Check cuda_adapter in runtimes.json.')
        torch.cuda.set_device(index)
        device = torch.device('cuda', index)
        name = torch.cuda.get_device_name(index)
    elif mode == 'gpu':
        import torch_directml as dml
        index = int(config.get('directml_adapter', 0))
        if not 0 <= index < dml.device_count():
            raise RuntimeError('No matching DirectML adapter.')
        device = dml.device(index)
        name = dml.device_name(index)
    elif mode != 'cpu':
        raise ValueError('Unknown provider')
    a = torch.tensor([[1., 2.], [3., 4.]], device='cpu').to(device)
    result = a @ a
    if result.device.type != device.type or (mode != 'cpu' and result.device.type == 'cpu'):
        raise RuntimeError('Operation ran on the wrong device.')
    if mode == 'cuda':
        torch.cuda.synchronize(device)
    actual = result.cpu().tolist()
    if actual != [[7., 10.], [15., 22.]]:
        raise RuntimeError('Unexpected matrix product.')
    proof = dict(backend=mode, adapter=name, device=str(result.device), python=platform.python_version(),
                 system=platform.system(), torch=str(torch.__version__), cuda=torch.version.cuda,
                 operation='float32 matmul', result=actual, passed=True)
    if mode == 'cuda':
        proof['capability'] = list(torch.cuda.get_device_capability(device))
    if benchmark:
        seed = torch.Generator().manual_seed(41)
        host = torch.randn(512,512,generator=seed)
        x = host.to(device)
        reference = host[:4].double() @ host[:, :4].double()
        times = []
        for i in range(9):
            start = time.perf_counter()
            y = x @ x
            sample = y[:4,:4].cpu()
            if mode == 'cuda':
                torch.cuda.synchronize(device)
            if i >= 2:
                times.append((time.perf_counter()-start)*1000)
        if not torch.allclose(sample.double(),reference,rtol=2e-3,atol=0.005):
            raise RuntimeError('Benchmark sample failed the CPU comparison.')
        proof.update(seed=41, dimension=512, warmups=2, repetitions=len(times),
                     median_ms=round(statistics.median(times),4),
                     samples_ms=[round(v,4) for v in times], includes_readback=True)
    return device, proof


if __name__ == '__main__':
    root = Path(__file__).resolve().parent
    mode = sys.argv[1]
    settings = json.loads((root/'runtimes.json').read_text()) if (root/'runtimes.json').exists() else {}
    _, report = check(mode,settings,True)
    if mode == 'cuda':
        import hardware
        report['drivers'] = sorted({g['driver'] for g in hardware.nvidia()})
    print(json.dumps(report,indent=2))
