# Applications
This directory contains independently runnable applications.
Planned applications:
- `api`: synchronous HTTP entry point;
- `events`: RabbitMQ domain-event processing;
- `worker`: operational and asynchronous background jobs;
- `web`: Next.js user interface.
An application must own:
- a package manifest;
- build and test commands;
- runtime configuration validation;
- health checks;
- observability initialization;
- graceful startup and shutdown behavior.
Applications are not created directly on `main`. Each application begins with an
issue, design decision, tests, and a pull request.
