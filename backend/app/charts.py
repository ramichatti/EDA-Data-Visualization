"""Préparation des données pour le constructeur de graphiques."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from .i18n import AppError
from .profiler import text_to_datetime, text_to_numeric
from .utils import to_jsonable

AGGS = {"count", "sum", "mean", "median", "min", "max", "nunique"}


class ChartError(AppError):
    pass


def _num(s: pd.Series) -> pd.Series:
    if pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s):
        return s.astype(float)
    if pd.api.types.is_bool_dtype(s):
        return s.astype(float)
    return text_to_numeric(s)


def _dt(s: pd.Series) -> pd.Series:
    if pd.api.types.is_datetime64_any_dtype(s):
        return s.dt.tz_convert(None) if getattr(s.dt, "tz", None) is not None else s
    return text_to_datetime(s)


def _cat(s: pd.Series) -> pd.Series:
    return s.astype(str).where(s.notna(), "(∅)")


def _col(df: pd.DataFrame, name: str | None, label: str) -> pd.Series:
    if not name:
        raise ChartError("pick_column", axis=label)
    if name not in df.columns:
        raise ChartError("column_not_found", name=name)
    return df[name]


def _agg(grouped: Any, y: pd.Series | None, agg: str) -> pd.Series:
    if agg == "count" or y is None:
        return grouped.size()
    return getattr(grouped, agg)()


def build_chart(df: pd.DataFrame, spec: dict[str, Any]) -> dict[str, Any]:
    kind = spec.get("type", "bar")
    x_name, y_name, group_name = spec.get("x"), spec.get("y"), spec.get("group")
    agg = spec.get("agg", "count")
    if agg not in AGGS:
        raise ChartError("bad_agg")
    top_n = int(spec.get("top", 20))

    if kind == "histogram":
        x = _num(_col(df, x_name, "X")).dropna()
        if x.empty:
            raise ChartError("no_numeric")
        bins = int(spec.get("bins", 30))
        counts, edges = np.histogram(x, bins=max(2, min(bins, 200)))
        return {"type": "histogram", "edges": to_jsonable(edges), "counts": to_jsonable(counts), "x": x_name}

    if kind in ("bar", "pie"):
        x = _cat(_col(df, x_name, "X"))
        y = _num(df[y_name]) if (y_name and agg != "count") else None
        if group_name and kind == "bar":
            g = _cat(_col(df, group_name, "group"))
            frame = pd.DataFrame({"x": x, "g": g, "y": y if y is not None else 1})
            top_x = frame.groupby("x").size().nlargest(top_n).index
            top_g = frame.groupby("g").size().nlargest(10).index
            frame = frame[frame["x"].isin(top_x) & frame["g"].isin(top_g)]
            pivot = _agg(frame.groupby(["x", "g"])["y"], y, agg).unstack(fill_value=0)
            pivot = pivot.reindex(top_x).fillna(0)
            return {
                "type": "bar", "categories": [str(c) for c in pivot.index],
                "series": [{"name": str(c), "data": to_jsonable(pivot[c].values)} for c in pivot.columns],
                "x": x_name, "y": y_name, "agg": agg, "group": group_name,
            }
        frame = pd.DataFrame({"x": x, "y": y if y is not None else 1})
        res = _agg(frame.groupby("x")["y"], y, agg).sort_values(ascending=False)
        limit = 8 if kind == "pie" else top_n
        others = res.iloc[limit:]
        res = res.iloc[:limit]
        cats = [str(c) for c in res.index]
        vals = to_jsonable(res.values)
        if len(others) and kind == "pie" and agg in ("count", "sum"):
            cats.append("Autres")
            vals.append(to_jsonable(others.sum()))
        return {"type": kind, "categories": cats, "series": [{"name": y_name or "count", "data": vals}],
                "x": x_name, "y": y_name, "agg": agg, "truncated": int(len(others))}

    if kind == "line":
        xs = _col(df, x_name, "X")
        y = _num(df[y_name]) if (y_name and agg != "count") else None
        is_date = pd.api.types.is_datetime64_any_dtype(xs) or (xs.dtype == object and _dt(xs.head(500)).notna().mean() > 0.8)
        if is_date:
            xd = _dt(xs)
            frame = pd.DataFrame({"x": xd, "y": y if y is not None else 1}).dropna(subset=["x"])
            if frame.empty:
                raise ChartError("no_dates")
            span = (frame["x"].max() - frame["x"].min()).days
            freq = spec.get("freq") or ("D" if span <= 92 else "W" if span <= 730 else "M" if span <= 3650 else "Y")
            period = frame["x"].dt.to_period(freq)
            res = _agg(frame.groupby(period)["y"], y, agg).sort_index()
            series_name = y_name or "count"
            if group_name:
                g = _cat(df.loc[frame.index, group_name])
                top_g = g.value_counts().head(8).index
                frame = frame.assign(g=g)
                frame = frame[frame["g"].isin(top_g)]
                pivot = _agg(frame.groupby([frame["x"].dt.to_period(freq), "g"])["y"], y, agg).unstack(fill_value=0).sort_index()
                return {"type": "line", "categories": [str(p) for p in pivot.index],
                        "series": [{"name": str(c), "data": to_jsonable(pivot[c].values)} for c in pivot.columns],
                        "x": x_name, "y": y_name, "agg": agg, "freq": freq}
            return {"type": "line", "categories": [str(p) for p in res.index],
                    "series": [{"name": series_name, "data": to_jsonable(res.values)}],
                    "x": x_name, "y": y_name, "agg": agg, "freq": freq}
        xn = _num(xs)
        frame = pd.DataFrame({"x": xn, "y": y if y is not None else 1}).dropna(subset=["x"])
        res = _agg(frame.groupby("x")["y"], y, agg).sort_index()
        if len(res) > 2000:
            res = res.iloc[:: max(1, len(res) // 2000)]
        return {"type": "line", "categories": to_jsonable(res.index.values),
                "series": [{"name": y_name or "count", "data": to_jsonable(res.values)}],
                "x": x_name, "y": y_name, "agg": agg}

    if kind == "scatter":
        xn = _num(_col(df, x_name, "X"))
        yn = _num(_col(df, y_name, "Y"))
        frame = pd.DataFrame({"x": xn, "y": yn})
        if group_name:
            frame["g"] = _cat(df[group_name])
        frame = frame.dropna(subset=["x", "y"])
        n_total = len(frame)
        if n_total > 3000:
            frame = frame.sample(3000, random_state=0)
        corr = float(frame["x"].corr(frame["y"])) if n_total > 2 else None
        # Droite de régression
        trend = None
        if n_total > 2 and frame["x"].nunique() > 1:
            slope, intercept = np.polyfit(frame["x"], frame["y"], 1)
            x0, x1 = float(frame["x"].min()), float(frame["x"].max())
            trend = [[x0, x0 * slope + intercept], [x1, x1 * slope + intercept]]
        if group_name:
            top_g = frame["g"].value_counts().head(8).index
            series = [{"name": str(gv), "data": frame.loc[frame["g"] == gv, ["x", "y"]].values.tolist()} for gv in top_g]
        else:
            series = [{"name": f"{x_name} × {y_name}", "data": frame[["x", "y"]].values.tolist()}]
        return {"type": "scatter", "series": to_jsonable(series), "x": x_name, "y": y_name,
                "sampled": n_total > 3000, "total": n_total, "correlation": to_jsonable(corr), "trend": to_jsonable(trend)}

    if kind == "box":
        yn = _num(_col(df, y_name, "Y"))
        if x_name:
            g = _cat(df[x_name])
            top_g = g.value_counts().head(15).index
            groups = [(str(gv), yn[g == gv].dropna()) for gv in top_g]
        else:
            groups = [(y_name, yn.dropna())]
        boxes, labels, outliers = [], [], []
        for i, (label, vals) in enumerate(groups):
            if vals.empty:
                continue
            q1, med, q3 = vals.quantile([0.25, 0.5, 0.75])
            iqr = q3 - q1
            lo, hi = q1 - 1.5 * iqr, q3 + 1.5 * iqr
            inside = vals[(vals >= lo) & (vals <= hi)]
            boxes.append([float(inside.min()), float(q1), float(med), float(q3), float(inside.max())])
            labels.append(label)
            out = vals[(vals < lo) | (vals > hi)]
            if len(out) > 200:
                out = out.sample(200, random_state=0)
            outliers.extend([[len(labels) - 1, float(v)] for v in out])
        return {"type": "box", "categories": labels, "boxes": to_jsonable(boxes), "outliers": to_jsonable(outliers),
                "x": x_name, "y": y_name}

    raise ChartError("unknown_chart", kind=kind)
