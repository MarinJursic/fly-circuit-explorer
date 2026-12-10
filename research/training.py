"""Fit an exploratory next-choice model, holding out one full fly session at a time."""

import json
from pathlib import Path

import numpy as np
from scipy.optimize import minimize
from scipy.special import expit

ROOT = Path(__file__).resolve().parents[1]
INPUT = ROOT / "research/data/training-choices.json"
OUTPUT = ROOT / "src/training/behavior.json"
RATES = np.array([.025, .05, .1, .2, .35, .55, .8])
BASELINES = {"constant": [[0]], "lastChoice": [[0, 1]]}
LEARNERS = [[0, 1, 2 + i] for i in range(len(RATES))]


def read_session(record):
    choice = np.asarray(record["choice"]).ravel()
    reward = np.asarray(record["reward"]).ravel()
    valid = choice >= 0
    assert np.all(valid[:np.sum(valid)]) and not np.any(reward[~valid])
    assert np.isin(choice[valid], (0, 1)).all() and np.isin(reward, (0, 1)).all()
    return choice[valid], reward[valid]


def features(choice, reward):
    values = np.full((len(RATES), 2), .5)
    matrix = np.ones((len(choice), len(RATES) + 2))
    for i, (action, outcome) in enumerate(zip(choice, reward)):
        matrix[i, 1] = 0 if i == 0 else 2 * choice[i - 1] - 1
        matrix[i, 2:] = values[:, 1] - values[:, 0]
        values[:, action] += RATES * (outcome - values[:, action])
    return matrix


def loss(beta, matrix, targets):
    logits = np.sum(matrix * beta, axis=1)
    cost = np.logaddexp(0, logits) - targets * logits
    gradient = np.mean(matrix * (expit(logits) - targets)[:, None], axis=0)
    return cost.mean(), gradient


def best_fit(matrix, targets, configs):
    fits = []
    for columns in configs:
        bounds = [(None, None)] * len(columns)
        if len(columns) == 3:
            bounds[-1] = (0, None)
        result = minimize(
            loss, np.zeros(len(columns)), args=(matrix[:, columns], targets),
            jac=True, method="L-BFGS-B", bounds=bounds,
        )
        if not result.success:
            raise RuntimeError(result.message)
        fits.append((result.fun, result.x, columns))
    return min(fits, key=lambda fit: fit[0])


def evaluate(records):
    sessions = [read_session(record) for record in records]
    matrices = [features(*session) for session in sessions]
    methods = {**BASELINES, "rewardLearning": LEARNERS}

    def split(held_out):
        excluded = set(held_out)
        matrix = np.concatenate([x for i, x in enumerate(matrices) if i not in excluded])
        targets = np.concatenate([choice for i, (choice, _) in enumerate(sessions) if i not in excluded])
        scores = {}
        for method, configs in methods.items():
            _, beta, columns = best_fit(matrix, targets, configs)
            scores[method] = [
                float(loss(beta, matrices[i][:, columns], sessions[i][0])[0])
                for i in held_out
            ]
        return scores

    outcomes = {method: [] for method in methods}
    for i in range(len(sessions)):
        for method, scores in split([i]).items():
            outcomes[method].extend(scores)

    # Prefix labels from the archive filenames identify the two recording batches.
    cohorts = {}
    for year in ("2020", "2021"):
        held_out = [
            i for i, record in enumerate(records)
            if record["path"].rsplit("/", 1)[-1].startswith(year)
        ]
        cohorts[year] = {
            "sessions": len(held_out),
            "average": {method: float(np.mean(scores)) for method, scores in split(held_out).items()},
        }

    targets = np.concatenate([choice for choice, _ in sessions])
    _, beta, columns = best_fit(np.concatenate(matrices), targets, LEARNERS)
    # First complete session by archived path, chosen independently of its outcome.
    replay_index = min(
        (i for i, session in enumerate(sessions) if len(session[0]) == 240),
        key=lambda i: records[i]["path"],
    )
    choice, reward = sessions[replay_index]
    return {
        "sessionCount": len(sessions),
        "recordedChoices": len(targets),
        "perSession": outcomes,
        "byRecordingYear": cohorts,
        "average": {method: float(np.mean(values)) for method, values in outcomes.items()},
        "demonstrator": {"parameters": beta.tolist(), "rate": float(RATES[columns[-1] - 2])},
        "recording": {
            "path": records[replay_index]["path"],
            "sha256": records[replay_index]["hash"],
            "choice": choice.tolist(),
            "reward": reward.tolist(),
        },
    }


def main():
    results = evaluate(json.loads(INPUT.read_text()))
    OUTPUT.write_text(json.dumps(results, separators=(",", ":")) + "\n")
    print(results["sessionCount"], results["recordedChoices"], results["average"])


if __name__ == "__main__":
    main()
