"""
Pillar 5 — Phase 1 Analysis Runner
Run this file to execute the full Phase 1 pipeline:
    python pillar5/analyze.py

Outputs saved to: pillar5/outputs/
"""

import os


def main() -> None:
    os.makedirs("./outputs", exist_ok=True)

    print("\n" + "=" * 60)
    print("PILLAR 5 — PHASE 1: DATASET ANALYSIS")
    print("=" * 60)

    # --------------------------------------------------
    # Step 1: Load datasets
    # --------------------------------------------------
    print("\n[STEP 1] Loading datasets...")
    from loader import load_ham_metadata, load_wound_file_lists

    ham_df = load_ham_metadata()
    wound_data = load_wound_file_lists()

    # --------------------------------------------------
    # Step 2: Basic analysis
    # --------------------------------------------------
    has_labels = (ham_df["dx"] != "unknown").any()

    if has_labels:
        print("\n[STEP 2] HAM10000 class counts:")
        class_counts = ham_df["dx"].value_counts()
        print(class_counts.to_string())
        majority = class_counts.iloc[0]
        minority = class_counts.iloc[-1]
        imbalance_ratio = majority / minority
        print(f"\nImbalance ratio (majority/minority): {imbalance_ratio:.1f}x")
        if imbalance_ratio > 10:
            print("WARNING: SEVERE class imbalance detected — sampling strategy is mandatory.")
    else:
        print("\n[STEP 2] Skipping class analysis — metadata CSV not available.")
        print(f"         Total HAM images found: {len(ham_df)}")
        print("         Download HAM10000_metadata.csv from Kaggle for full analysis.")

    # --------------------------------------------------
    # Step 3: Quality checks
    # --------------------------------------------------
    from quality_check import run_all_quality_checks

    run_all_quality_checks(ham_df, wound_data)

    # --------------------------------------------------
    # Step 4: Visualization
    # --------------------------------------------------
    print("\n[STEP 4] Generating visualizations...")
    from visualize import plot_class_distribution, plot_ham_samples, plot_wound_overlays

    plot_class_distribution(ham_df)
    plot_ham_samples(ham_df, samples_per_class=5)
    plot_wound_overlays(wound_data, n=4)

    # --------------------------------------------------
    # Step 5: Preprocessing plan
    # --------------------------------------------------
    from preprocessing_plan import print_preprocessing_plan

    print_preprocessing_plan()

    print("\n✅ Phase 1 Analysis complete. Review outputs in pillar5/outputs/")


if __name__ == "__main__":
    main()
