from dataset import DFUClassificationDataset

ds = DFUClassificationDataset(root="data", split="train")
print(len(ds))
img, label = ds[0]
print(img.shape, label)