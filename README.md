# DoE and QbD Platform

Pharmaceutical Quality by Design (QbD) and Design of Experiments (DoE) platform supporting QTPP/CQA derivation, FMEA risk assessment, classical RSM design & analysis, and Constrained Multi-Objective Bayesian Optimization (**CMOBO**).

## CMOBO Engine (`backend/optimization/cmobo`)

### Purpose
The CMOBO engine sits alongside the classical DOE/RSM engine (available under the **Advanced** engine selector on the Optimization step) to propose feasible Pareto-optimal confirmation experiments when optimizing multiple competing CQAs under process and quality constraints.

### Inputs
- **Factors (`FactorSpec`)**: Factor names, engineering `[low, high]` bounds, type (`continuous` / `discrete`), and optional process tolerances (`factor_tolerances`) for robustness evaluation.
- **Responses (`ResponseSpec`)**: Objective direction (`maximize` / `minimize` / `target`) and optional CQA specification limits (`min_limit` / `max_limit`), pre-filled from the study's CQA derivation where available.
- **Constraints (`ConstraintSpec`)**:
  - `factor_bound`: Tightened factor limits enforced in `optimize_acqf` bounds.
  - `linear_factor`: Linear combinations of factors (e.g., `SolventA + SolventB <= 1`) mapped to normalized `[0, 1]^d` space.
  - `response_limit`: Hard probabilistic outcome constraints (passed to `qLogNoisyExpectedHypervolumeImprovement`) or soft penalty constraints.
- **Settings**: `n_candidates` (`5–10`), `seed`, `mc_samples`, and historical DOE runs (`study_id` or inline `observations`).

### Outputs
- **Ranked `CandidateResult` list**: Factor setpoints in engineering units, GP posterior `predicted_means` and `predicted_stds`, `feasibility_probability`, `is_pareto`, and Monte Carlo `robustness` (`joint_pass_probability`, `individual_pass_probabilities`, optional tolerance-perturbed pass probability, and 5th/50th/95th percentiles).
- **Observed Pareto Front**: Non-dominated feasible runs from the current dataset.
- **GP Model Quality & Warnings**: Leave-one-out cross-validation (`R²`, `RMSE`, `reliable`) per response and warnings if fewer feasible candidates exist than requested.
- **API Endpoints**: `POST /optimization/cmobo/suggest`, `GET /optimization/cmobo/jobs/{job_id}`, `POST /optimization/cmobo/feedback`, and `GET /optimization/cmobo/history/{experiment_id}`.

### Limitations
- Requires at least `d + 2` valid, non-constant runs (with non-missing numeric values) to fit the GP surrogates.
- Independent `SingleTaskGP` models (`ModelListGP`) assume Gaussian noise and do not model inter-response correlations directly.
- Categorical/discrete factors are handled via continuous relaxation followed by rounding to the nearest valid level.
- High-dimensional spaces (`d > 8`) or tightly constrained infeasible regions may yield fewer feasible candidates than requested.
