# Deployment Plan

Environment: dev
Target namespace: opsforge
Strategy: Kubernetes GitOps using Argo CD with GHCR images

1. Review generated files.
2. Configure secrets.
3. Build and push GHCR images.
4. Apply GitOps manifests.
5. Validate probes, logs, and security scan results.
