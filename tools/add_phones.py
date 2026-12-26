"""Adds the sound-of-each-frame layer to the 4-bit network: one more output, 160 KB, no extra listening time. -> models/onnx/web.onnx"""
import numpy as np, onnx
from onnx import helper, numpy_helper as nh, TensorProto
m = onnx.load("models/onnx/q4.onnx"); g = m.graph; z = np.load("models/phones.npz"); pr = z["prior"]
g.initializer.extend([nh.from_array(z["W"].astype(np.float32), "phones.W"), nh.from_array((z["b"]).astype(np.float32), "phones.b"), nh.from_array((-.5 * pr).astype(np.float32), "phones.prior"), nh.from_array(np.array([1, 50, len(pr)], np.int64), "phones.shape")])
g.node.extend([helper.make_node("MatMul", ["add_29", "phones.W"], ["phones.x"]), helper.make_node("Add", ["phones.x", "phones.b"], ["phones.logit"]), helper.make_node("LogSoftmax", ["phones.logit"], ["phones.logp"], axis=-1), helper.make_node("Add", ["phones.logp", "phones.prior"], ["phones"])])
g.output.append(helper.make_tensor_value_info("phones", TensorProto.FLOAT, [1, 50, len(pr)])); onnx.checker.check_model(m); onnx.save(m, "models/onnx/web.onnx"); print("ok", list(z["names"]))
