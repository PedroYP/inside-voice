"""usage: python tools/quantize.py <bits: 4|8>  -> models/onnx/q<bits>.onnx (single file, browser ready)

MatMul weights go to 4 or 8 bits, convolutions are stored as float16 and widened on load.
"""
import os, sys
import numpy as np, onnx
from onnx import TensorProto, helper, numpy_helper as nh
from onnxruntime.quantization import matmul_nbits_quantizer as q, quant_utils

bits = int(sys.argv[1])
model = onnx.load("models/onnx/fp32.onnx"); g = model.graph
init = {t.name: t for t in g.initializer}
nodes = []
for n in g.node:  # Gemm -> MatMul + Add, otherwise the attention outputs stay in float32
    a = {x.name: helper.get_attribute_value(x) for x in n.attribute}
    if n.op_type == "Gemm" and n.input[1] in init and a.get("alpha", 1) == 1 and a.get("beta", 1) == 1 and not a.get("transA", 0):
        w = nh.to_array(init[n.input[1]])
        if a.get("transB", 0): w = w.T
        name = n.input[1] + "_mm"; g.initializer.append(nh.from_array(np.ascontiguousarray(w), name))
        nodes += [helper.make_node("MatMul", [n.input[0], name], [n.output[0] + "_mm"], n.name + "_mm"),
                  helper.make_node("Add", [n.output[0] + "_mm", n.input[2]], [n.output[0]], n.name + "_add")]
    else: nodes.append(n)
del g.node[:]; g.node.extend(nodes)
used = {i for n in g.node for i in n.input}
for t in [t for t in g.initializer if t.name not in used]: g.initializer.remove(t)

cfg = q.DefaultWeightOnlyQuantConfig(block_size=32, is_symmetric=True, accuracy_level=4, bits=bits, quant_format=quant_utils.QuantFormat.QOperator, op_types_to_quantize=("MatMul",))
z = q.MatMulNBitsQuantizer(model, bits=bits, algo_config=cfg); z.process(); m = z.model.model; g = m.graph

convs = {n.input[1] for n in g.node if n.op_type == "Conv"}; casts = []
for t in list(g.initializer):
    if t.name in convs:
        h = nh.from_array(nh.to_array(t).astype(np.float16), t.name + "_f16"); g.initializer.remove(t); g.initializer.append(h)
        casts.append(helper.make_node("Cast", [h.name], [t.name], t.name + "_cast", to=TensorProto.FLOAT))
rest = list(g.node); del g.node[:]; g.node.extend(casts + rest)
p = f"models/onnx/q{bits}.onnx"; onnx.save(m, p); print(p, round(os.path.getsize(p) / 1e6, 1), "MB")
