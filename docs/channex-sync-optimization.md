---
description: Review and code optimization suggesetion
---

## Workflow Overview — Code & Feature Review Optimization

This workflow defines a structured process to **discover, review, optimize, and report on existing code or features** with a focus on quality, performance, and maintainability.

> **Note:**  
> The workflow is marked with `// turbo-all`, so all execution commands auto-run without requiring manual approval.  
> Invoke this workflow using:  
> **`/code-feature-review`**

---

## Phase 1: Code Discovery & Inventory

### Objectives
- Identify all files related to the target feature or module
- Understand feature boundaries and dependencies

### Activities
- Run commands to locate feature-related files
- Identify:
  - Entry points (controllers, handlers, services)
  - Business logic and helpers
  - Database access layers
  - Background jobs, schedulers, or workers (if any)
- Document file responsibilities

### Outputs
- Complete file inventory
- Feature dependency map

---

## Phase 2: Code Review & Quality Analysis

### Static Code Review Checklist
- Error handling and fallback logic
- Code readability and structure
- Naming conventions and consistency
- Type safety and validation
- Async/await and concurrency handling
- Logging and observability
- Configuration and environment usage

### Performance Review Checklist
- Database query efficiency
- N+1 query risks
- Memory usage and object lifecycle
- Algorithmic complexity
- Redundant computations
- Caching opportunities

### Outputs
- Code quality issues list
- Performance bottlenecks list

---

## Phase 3: Performance Metrics Collection

### Metrics Documentation Templates

| Metric Type        | Examples                                                     |
|--------------------|--------------------------------------------------------------|
| Execution Time     | Avg response time, P95 latency                               |
| Resource Usage     | Memory consumption, CPU usage                                |
| Code Complexity    | Lines of code, cyclomatic complexity, function count         |
| Database Usage     | Queries per request, slow queries                            |
| Error Metrics      | Error rate, exception frequency                              |

### Outputs
- Baseline performance metrics
- Benchmark data for comparison

---

## Phase 4: Improvement Analysis

### Issue Documentation Template
- **Severity:** Low / Medium / High / Critical
- **Type:** Performance / Reliability / Maintainability / Security
- **Location:** File, module, or function
- **Description:** Clear problem statement
- **Expected Impact:** Speed, stability, cost, or readability improvement

### Prioritization Matrix (Impact vs Effort)
- **P0:** High impact, low effort
- **P1:** High impact, medium effort
- **P2:** Medium impact, medium effort
- **P3:** Low impact or high effort

### Outputs
- Prioritized optimization backlog

---

## Phase 5: Implementation Recommendations

### Categories
- **Quick Wins (< 1 hour)**
  - Small refactors
  - Removing dead code
  - Improving logging and guards

- **Short-Term Improvements (1–2 sprints)**
  - Query optimization
  - Refactoring complex functions
  - Adding caching or batching

- **Long-Term Roadmap Items**
  - Architectural improvements
  - Modularization or service extraction
  - Performance monitoring and alerting

### Outputs
- Actionable improvement plan

---

## Phase 6: Reporting

### Executive Summary Template
- Feature health overview
- Key technical risks
- Top optimization opportunities
- Expected impact after improvements

### Metrics Dashboard (ASCII Example)