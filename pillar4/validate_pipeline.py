import argparse
from pathlib import Path

from inference import load_trained_model, run_inference


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model-path", type=str, default="outputs/models/best_model.pth")
    parser.add_argument("--good-image", type=str, required=True)
    parser.add_argument("--blurry-image", type=str, required=True)
    parser.add_argument("--dark-image", type=str, required=True)
    return parser.parse_args()


def run_case(
    name: str,
    image_path: str,
    expected_valid: bool,
    model,
    device,
) -> bool:
    result = run_inference(model, device, image_path)

    print(f"[{name}] image: {image_path}")
    print(result)

    valid_ok = result.get("valid") == expected_valid
    print(f"[{name}] valid_flag_ok: {valid_ok}")

    if expected_valid:
        has_reasonable_class = isinstance(result.get("grade"), int) and 0 <= result["grade"] <= 3
        print(f"[{name}] class_in_range_0_3: {has_reasonable_class}")
        return valid_ok and has_reasonable_class

    return valid_ok


def main() -> None:
    args = parse_args()

    for path_value in [args.good_image, args.blurry_image, args.dark_image]:
        if not Path(path_value).exists():
            raise FileNotFoundError(f"Image not found: {path_value}")

    model, device = load_trained_model(args.model_path)

    good_ok = run_case("good", args.good_image, True, model, device)
    blurry_ok = run_case("blurry", args.blurry_image, False, model, device)
    dark_ok = run_case("dark", args.dark_image, False, model, device)

    print("summary")
    print(f"quality_gate_good_case: {good_ok}")
    print(f"quality_gate_blurry_case: {blurry_ok}")
    print(f"quality_gate_dark_case: {dark_ok}")


if __name__ == "__main__":
    main()
