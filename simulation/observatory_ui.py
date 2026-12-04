"""Lightweight Solara reactivity & Matplotlib plot helpers for the Observatory UI.

Replaces `mesa.visualization` (`make_plot_component`, `force_update`, `update_counter`)
so the optional Observatory runs directly on Solara + Matplotlib without Mesa.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from matplotlib.figure import Figure
import solara

update_counter = solara.reactive(0)


def force_update() -> None:
    """Trigger a Solara re-render for components subscribed to `update_counter`."""
    update_counter.value += 1


def make_plot_component(
    measure: dict[str, str] | list[str] | str,
    post_process: Callable[[Any], None] | None = None,
    save_format: str = "svg",
):
    """Return a Solara component plotting model time-series from `model.metrics.vars`."""
    if isinstance(measure, str):
        series_map = {measure: None}
    elif isinstance(measure, list):
        series_map = {name: None for name in measure}
    else:
        series_map = dict(measure)

    @solara.component
    def _MetricsPlot(model: Any):
        update_counter.get()
        fig = Figure()
        ax = fig.subplots()

        metrics = getattr(model, "metrics", None) or getattr(model, "datacollector", None)
        data: dict[str, list[Any]] = getattr(metrics, "vars", None) or getattr(metrics, "model_vars", {}) or {}

        plotted = False
        for name, color in series_map.items():
            values = data.get(name) or []
            if values:
                kwargs: dict[str, Any] = {"label": name}
                if color:
                    kwargs["color"] = color
                ax.plot(range(len(values)), values, **kwargs)
                plotted = True

        if plotted:
            ax.legend()

        if post_process is not None:
            post_process(ax)

        solara.FigureMatplotlib(fig, format=save_format)

    return _MetricsPlot
