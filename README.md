# NeGECAD project page

Source of <https://negecad.github.io>, the project page of "NeGECAD: Neural Geometry Encoding for CAD Program Reconstruction of Curved Surfaces" (AAAI 2027).

The code is at <https://github.com/Hyrsta/NeGECAD>.

## 3D comparison

`static/models/` holds the meshes of the 3D comparison. There are nine Fusion360 test meshes. Each file has the reconstructions of cadrille, NeGECAD (mesh) and NeGECAD (mesh + 4 views), and the ground truth. Each mesh is centered and scaled to a largest extent of 1, as in the evaluation.

The ground-truth meshes are a portion of the [Fusion 360 Gallery Dataset](https://github.com/AutodeskAILab/Fusion360GalleryDataset). They are for non-commercial research use only, under the license of that dataset.

The viewer uses [three.js](https://threejs.org) (MIT license), loaded from a CDN.
