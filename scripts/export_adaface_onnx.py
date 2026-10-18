"""Export the official AdaFace IR-101 (WebFace12M) checkpoint to ONNX.

Run once on Google Colab (PyTorch is preinstalled there), then copy the result to
models/adaface/adaface_ir101_webface12m.onnx on your machine. SPYDER runs the
ONNX file with onnxruntime, so it never needs PyTorch.

Colab cells:

    !git clone https://github.com/mk-minchul/AdaFace.git
    %cd AdaFace
    !pip install -q gdown onnx
    # Checkpoint link from the AdaFace README ("IR-101, WebFace12M"):
    !gdown --fuzzy "<Google Drive link to adaface_ir101_webface12m.ckpt>"
    !python /path/to/export_adaface_onnx.py adaface_ir101_webface12m.ckpt

Then download adaface_ir101_webface12m.onnx from the Colab file browser.
"""

from __future__ import annotations

import sys


def main(checkpoint: str, output: str = "adaface_ir101_webface12m.onnx") -> None:
    import net  # from the cloned AdaFace repository
    import torch

    model = net.build_model("ir_101")
    state = torch.load(checkpoint, map_location="cpu")["state_dict"]
    weights = {k.removeprefix("model."): v for k, v in state.items() if k.startswith("model.")}
    model.load_state_dict(weights)
    model.eval()

    class EmbeddingOnly(torch.nn.Module):
        """AdaFace returns (embedding, norm); keep only the embedding."""

        def __init__(self, inner):
            super().__init__()
            self.inner = inner

        def forward(self, x):
            return self.inner(x)[0]

    dummy = torch.randn(1, 3, 112, 112)
    torch.onnx.export(
        EmbeddingOnly(model),
        dummy,
        output,
        input_names=["input"],
        output_names=["embedding"],
        dynamic_axes={"input": {0: "batch"}, "embedding": {0: "batch"}},
        opset_version=17,
    )
    print(f"Wrote {output}")


if __name__ == "__main__":
    main(*sys.argv[1:])
