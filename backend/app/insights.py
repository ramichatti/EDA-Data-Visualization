"""Insights automatiques (sans IA) : clés + paramètres, rendus en FR/EN par i18n."""

from __future__ import annotations

from typing import Any


def _r(v: Any, nd: int = 2) -> Any:
    if isinstance(v, float):
        return round(v, nd)
    return v


def build_insights(profile: dict[str, Any]) -> list[dict[str, Any]]:
    """Liste triée de {level, key, params, column}."""
    ins: list[dict[str, Any]] = []
    ov, q, cols = profile["overview"], profile["quality"], profile["columns"]

    def add(level: str, key: str, column: str | None = None, **params: Any) -> None:
        ins.append({"level": level, "key": key, "column": column, "params": params})

    if q["score"] >= 90:
        add("success", "quality_great", score=round(q["score"]))
    elif q["score"] < 70:
        add("warning", "quality_poor", score=round(q["score"]), high=q["issue_counts"]["high"])

    if ov["duplicate_rows"]:
        add("warning", "duplicates", n=ov["duplicate_rows"], pct=round(ov["duplicate_pct"], 1))

    miss = sorted([c for c in cols if c["missing_pct"] > 0], key=lambda c: -c["missing_pct"])
    if miss:
        w = miss[0]
        add("warning" if w["missing_pct"] > 20 else "info", "missing", w["name"],
            count=len(miss), col=w["name"], pct=round(w["missing_pct"], 1))
    else:
        add("success", "no_missing")

    for p in [p for p in profile["correlations"].get("pairs") or [] if abs(p["pearson"] or 0) >= 0.7][:3]:
        add("info", "correlation", a=p["a"], b=p["b"], r=p["pearson"], strength=p["strength"], direction=p["direction"])
    cat = (profile["correlations"].get("categorical") or {}).get("pairs") or []
    for p in [p for p in cat if (p["cramers_v"] or 0) >= 0.5][:2]:
        add("info", "association", a=p["a"], b=p["b"], v=p["cramers_v"], strength=p["strength"])

    for c in cols:
        num = c.get("numeric") or {}
        name = c["name"]
        if c["semantic_type"] == "numeric" and num:
            skew = num.get("skew")
            if skew is not None and abs(skew) >= 2:
                add("tip", "skewed", name, col=name, skew=_r(skew, 1), median=_r(num["median"]), mean=_r(num["mean"]))
            if num.get("outliers_pct", 0) > 3:
                add("warning", "outliers", name, col=name, n=num["outliers"],
                    lo=_r(num["outlier_bounds"][0]), hi=_r(num["outlier_bounds"][1]))
        if c["semantic_type"] == "identifier":
            add("info", "identifier", name, col=name)
        if c["semantic_type"] == "constant":
            add("tip", "constant", name, col=name)
        if c.get("stored_as_text"):
            add("tip", "stored_as_text", name, col=name, type=c["semantic_type"])
        if c["semantic_type"] == "categorical" and c.get("top") and c["top"]["values"]:
            top = c["top"]["values"][0]
            if top["pct"] >= 80 and c["unique"] > 1:
                add("info", "dominant", name, col=name, value=str(top["value"]), pct=round(top["pct"]))
        dts = c.get("datetime")
        if dts:
            add("info", "period", name, col=name, start=str(dts["min"])[:10], end=str(dts["max"])[:10], days=dts["span_days"])

    order = {"warning": 0, "info": 1, "tip": 2, "success": 3}
    ins.sort(key=lambda i: order.get(i["level"], 9))
    return ins[:30]
