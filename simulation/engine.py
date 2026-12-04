"""Game-first simulation engine core for Miraverse Living World.

Provides lightweight, dependency-free primitives (`World`, `Agent`, `Metrics`)
replacing Mesa's Model, Agent, AgentSet, and DataCollector so the simulation
runs headless with only the Python standard library.
"""

from __future__ import annotations

import random
from collections.abc import Callable
from typing import Any

ENGINE_NAME = "Miraverse Engine"
ENGINE_VERSION = "1.0"


class Metrics:
    """Lightweight time-series collector for model-level simulation metrics."""

    def __init__(self, model_reporters: dict[str, Callable[[Any], Any]] | None = None):
        self.model_reporters: dict[str, Callable[[Any], Any]] = dict(model_reporters or {})
        self.model_vars: dict[str, list[Any]] = {name: [] for name in self.model_reporters}

    @property
    def vars(self) -> dict[str, list[Any]]:
        return self.model_vars

    def collect(self, model: Any) -> None:
        for name, reporter in self.model_reporters.items():
            self.model_vars.setdefault(name, []).append(reporter(model))

    def clear(self) -> None:
        for series in self.model_vars.values():
            series.clear()


class Agent:
    """Base entity registered in a `World` instance."""

    def __init__(self, model: World):
        self.model = model
        self.unique_id: int = model._next_agent_id()
        model.register_agent(self)

    @property
    def random(self) -> random.Random:
        return self.model.random

    def step(self) -> None:
        """Advance this agent by one simulation tick."""


class World:
    """Minimal headless simulation world holding agents, RNG, and metrics."""

    def __init__(self, seed: int | None = None):
        self.random: random.Random = random.Random(seed)
        self._agent_id_counter: int = 0
        self.agents: list[Any] = []
        self.steps: int = 0
        self.metrics: Metrics = Metrics()

    def _next_agent_id(self) -> int:
        self._agent_id_counter += 1
        return self._agent_id_counter

    def register_agent(self, agent: Any) -> None:
        if agent not in self.agents:
            self.agents.append(agent)

    def remove_agent(self, agent: Any) -> None:
        if agent in self.agents:
            self.agents.remove(agent)

    def step_agents_shuffled(self) -> None:
        """Step all registered agents in a freshly shuffled order using `self.random`."""
        order = list(self.agents)
        self.random.shuffle(order)
        for agent in order:
            agent.step()
