"""Create patient-exclusive train/validation/test splits from a reviewed CSV manifest."""
import argparse
from pathlib import Path
import pandas as pd
from sklearn.model_selection import GroupShuffleSplit


def split(frame, patient_column="patient_id", seed=301):
    first = GroupShuffleSplit(n_splits=1, test_size=.20, random_state=seed)
    development_index, test_index = next(first.split(frame, groups=frame[patient_column]))
    development, test = frame.iloc[development_index].copy(), frame.iloc[test_index].copy()
    second = GroupShuffleSplit(n_splits=1, test_size=.20, random_state=seed)
    train_index, validation_index = next(second.split(development, groups=development[patient_column]))
    train, validation = development.iloc[train_index].copy(), development.iloc[validation_index].copy()
    train["split"], validation["split"], test["split"] = "train", "validation", "test"
    result = pd.concat([train, validation, test]).sort_index()
    groups = {name: set(part[patient_column]) for name, part in result.groupby("split")}
    assert groups["train"].isdisjoint(groups["validation"] | groups["test"])
    assert groups["validation"].isdisjoint(groups["test"])
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--output", type=Path, default=Path("data/manifest-split.csv"))
    parser.add_argument("--patient-column", default="patient_id")
    args = parser.parse_args()
    output = split(pd.read_csv(args.manifest), args.patient_column)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    output.to_csv(args.output, index=False)
    print(output["split"].value_counts().to_string())
