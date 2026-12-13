from __future__ import annotations

from ..config import Settings
from .aws_ec2 import EC2Target
from .aws_lambda import LambdaTarget
from .base import BaseTargetAdapter
from .virtualbox import VirtualBoxTarget


class TargetRegistry:
    """Registry mapping logical target identifiers to concrete infrastructure adapters."""

    def __init__(
        self,
        settings: Settings,
        ec2_target: EC2Target | None = None,
        virtualbox_target: VirtualBoxTarget | None = None,
        lambda_target: LambdaTarget | None = None,
    ) -> None:
        self._adapters: dict[str, BaseTargetAdapter] = {
            "aws_ec2": ec2_target or EC2Target(settings),
            "virtualbox": virtualbox_target or VirtualBoxTarget(settings),
            "aws_lambda": lambda_target or LambdaTarget(settings),
        }

    def get(self, target_id: str) -> BaseTargetAdapter:
        adapter = self._adapters.get(target_id)
        if adapter is None:
            raise KeyError(f"Unknown target '{target_id}'.")
        return adapter

    def all_adapters(self) -> list[BaseTargetAdapter]:
        return [
            self._adapters["aws_ec2"],
            self._adapters["virtualbox"],
            self._adapters["aws_lambda"],
        ]

    def adapters_for_deployment_target(self, target_id: str) -> list[BaseTargetAdapter]:
        if target_id == "both":
            return [self._adapters["aws_ec2"], self._adapters["virtualbox"]]
        return [self.get(target_id)]
