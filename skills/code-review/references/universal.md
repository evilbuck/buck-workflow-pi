# Universal lens — constructive, language-specific review

Review local changes, a scoped path/glob or patch, or a single PR. With no local scope, consider staged and unstaged changes as well as relevant branch changes. For a PR use the parent skill's pinned evidence procedure; read its description, linked requirements and existing CI status (do not execute PR-supplied code). Review path names and evidence at the pin, not at a newer HEAD.

1. Identify what the change must accomplish. For a large diff use `python3 <skill_dir>/scripts/pr-analyzer.py -f <diff>` to prioritize high-risk buckets.
2. Load only the relevant language and cross-cutting guides below. Review correctness, architecture, reuse, performance, security controls, and test quality. Use existing benign defensive checks or static evidence; distinguish proven defects from unanswered questions.
3. Bucket findings by severity and group duplicates by cause. Provide concrete evidence, observed failure conditions and a fix, not style preferences or speculation.
4. Retain a report with verdict (approve/comment/request changes), summary, strengths, findings, posting status, and next step. For a PR use the `YYYY-MM-DD.<pr-number>-<kebab-title>` subject and `review-pr-<N>.md`; for a local diff use its resolved subject or `YYYY-MM-DD.review-<slug>` and `review-<slug>-YYYY-MM-DD.md`. Include the pinned head and, when posted, the returned review URL.

### Feedback and atomic GitHub delivery

The parent skill owns posting authorization, payload format, and dry-run. Local targets and explicitly local PR reviews stop at the retained report. A PR post includes only verified anchors in the selected side of the pinned diff; off-diff concerns stay in the summary.

| Label | Payload severity | Priority |
|---|---|---|
| 🔴 `[blocking]` | `critical` | Must fix before merge |
| 🟡 `[important]` | `warning` | Should address |
| 🟢 `[nit]` | `warning` | Optional |
| 💡 `[suggestion]`, 📚 `[learning]`, 🎉 `[praise]` | `warning` | Non-blocking |

Keep the label in the comment text. Choose `REQUEST_CHANGES` for blocking findings, `APPROVE` for a verified no-blocker review when formal approval is intended, or `COMMENT` for mixed/informational feedback and all self-reviews. Do not invent a substitute anchor to force an inline comment. Prefer a repair suggestion the author or maintainer can act on.

For your own changes, route small follow-ups to `/b-iterate` and substantial changes to `/b-plan`. Use `fix-pr --plan-only` to turn feedback others already left into a plan instead.

## Language-Specific Guides

Consult the detailed guide for the language under review:

| Language/Framework | Reference File | Key Topics |
|-------------------|----------------|------------|
| **React** | [React Guide](react.md) | Hooks, useEffect, React 19 Actions, RSC, Suspense, TanStack Query v5 |
| **Vue 3** | [Vue Guide](vue.md) | Composition API, 响应性系统, Props/Emits, Watchers, Composables |
| **Angular 17+** | [Angular Guide](angular.md) | Signals, Standalone, RxJS, Zoneless, 模板优化, 测试, 路由守卫, HttpInterceptor |
| **Rust** | [Rust Guide](rust.md) | 所有权/借用, Unsafe 审查, 异步代码, 取消安全性, 错误处理 |
| **TypeScript** | [TypeScript Guide](typescript.md) | 类型安全, async/await, 不可变性, 测试, 模块解析, TS 5.x |
| **Python** | [Python Guide](python.md) | 可变默认参数, 异常处理, 类属性 |
| **Django / DRF** | [Django Guide](django.md) | 安全审查, N+1 查询, Serializer 反模式, ViewSet, 异步视图 |
| **FastAPI** | [FastAPI Guide](fastapi.md) | Depends, Pydantic v2 validation, async correctness, sessions/N+1, auth vs authorization, test-driven verification |
| **Java** | [Java Guide](java.md) | Java 17/21 新特性, Spring Boot 3, 虚拟线程, Stream/Optional |
| **Java 8 / Legacy** | [Java 8 Guide](java8.md) | Java 8, Spring Boot 2, javax.*, Stream/Optional, java.time, CompletableFuture |
| **PHP** | [PHP Guide](php.md) | PHP 8.x type system, PDO, security review, Composer, PHPUnit/PHPStan |
| **Ruby / Rails** | [Ruby Guide](ruby.md) | Ruby semantics, Rails 8, Active Record, Active Job, security, testing |
| **C# / .NET** | [C# Guide](csharp.md) | C# 12 特性, 异步编程, EF Core, ASP.NET Core, LINQ |
| **Go** | [Go Guide](go.md) | 错误处理, goroutine/channel, context, 接口设计 |
| **Kotlin / Android** | [Kotlin Guide](kotlin.md) | 协程, Flow, Jetpack Compose, 空安全, 内存泄漏, 架构模式 |
| **Swift / SwiftUI** | [Swift Guide](swift.md) | Optionals, Swift Concurrency, Sendable/actors, SwiftUI property wrappers, value vs reference types, API design |
| **NestJS** | [NestJS Guide](nestjs.md) | 依赖注入, 分层架构, DTO 验证, Guard/Interceptor, 循环依赖 |
| **Svelte / SvelteKit** | [Svelte Guide](svelte.md) | Runes, Load 函数, Form Actions, Store 迁移, SSR/CSR 边界 |
| **C** | [C Guide](c.md) | 指针/缓冲区, 内存安全, UB, 安全编码, 可移植性, 测试 |
| **C++** | [C++ Guide](cpp.md) | RAII, 智能指针, C++20/23, constexpr, 测试 |
| **Zig** | [Zig Guide](zig.md) | Allocators, error unions, defer/errdefer, comptime, C interop |
| **CSS/Less/Sass** | [CSS Guide](css-less-sass.md) | 变量规范, !important, 性能优化, 响应式, 兼容性 |
| **Qt** | [Qt Guide](qt.md) | 对象模型, 信号/槽, Model/View, QML, Qt6 迁移, 测试 |

## Cross-Cutting Guides

Language-agnostic patterns applicable to all code reviews:

| Topic | Reference File | Key Topics |
|-------|----------------|------------|
| **Architecture Review** | [Architecture Review Guide](architecture-review-guide.md) | SOLID, anti-patterns, coupling/cohesion, dependency direction |
| **Performance Review** | [Performance Review Guide](performance-review-guide.md) | Web Vitals, N+1, algorithm complexity, memory leaks, caching |
| **Security Review** | [Security Review Guide](security-review-guide.md) | Defensive code review across stacks |
| **Universal Quality** | [Universal Quality Guide](code-quality-universal.md) | Reuse audit, parameter sprawl, leaky abstractions, nested conditionals, stringly-typed code, TOCTOU, no-op updates, redundant state |
| **Common Bugs** | [Common Bugs Checklist](common-bugs-checklist.md) | Language-specific bug patterns, common pitfalls |
| **SQL Injection Prevention** | [SQL Injection Guide](cross-cutting/sql-injection-prevention.md) | Parameterized queries, ORM safety, dynamic identifiers, detection |
| **XSS Prevention** | [XSS Prevention Guide](cross-cutting/xss-prevention.md) | Output encoding, CSP, input validation vs encoding, detection |
| **N+1 Queries** | [N+1 Queries Guide](cross-cutting/n-plus-one-queries.md) | Eager loading, batch fetching, DataLoader, detection |
| **Error Handling** | [Error Handling Guide](cross-cutting/error-handling-principles.md) | Fail fast, error hierarchy, anti-patterns, logging |
| **Async & Concurrency** | [Concurrency Guide](cross-cutting/async-concurrency-patterns.md) | Goroutines, async/await, actors, structured concurrency |
| **Review Best Practices** | [Code Review Best Practices](code-review-best-practices.md) | Communication, reviewer mindset, giving feedback, severity labels |

## Additional Resources

- [PR Review Template](../assets/pr-review-template.md)
- [Review Checklist](../assets/review-checklist.md)
