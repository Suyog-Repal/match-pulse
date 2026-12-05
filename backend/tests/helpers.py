from app.models import Delivery, Dismissal


def ball(
    over_no: int,
    runs: int = 0,
    *,
    striker: str = "A",
    non_striker: str = "B",
    bowler: str = "X",
    wides: int = 0,
    noballs: int = 0,
    byes: int = 0,
    out: str | None = None,
    kind: str = "bowled",
) -> Delivery:
    extras = wides + noballs + byes
    return Delivery(
        over_no=over_no,
        striker=striker,
        non_striker=non_striker,
        bowler=bowler,
        batter_runs=runs,
        extras=extras,
        wides=wides,
        noballs=noballs,
        dismissal=Dismissal(player_out=out, kind=kind) if out else None,
    )


def overs_of(runs_per_ball: list[int], start_over: int = 0) -> list[Delivery]:
    """Legal deliveries, six per over, with the given batter runs."""
    return [ball(start_over + n // 6, r) for n, r in enumerate(runs_per_ball)]
