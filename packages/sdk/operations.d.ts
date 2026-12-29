// Generated from @cogs/contracts. Run pnpm run sdk:generate to update.
export interface paths {
    "/api/v1/session": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Inspect session and first-use setup */
        get: operations["session"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Start an admin or demo session */
        post: operations["login"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Revoke this session */
        post: operations["logout"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/state": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read organisation, projects, assignments, factories and run histories */
        get: operations["state"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/org": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Initialise or edit the organisation */
        post: operations["saveOrganisation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/org/inference": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Confirm the saved AI connection without changing credentials */
        post: operations["confirmInference"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/org/complete": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Finish organisation setup with saved AI inference settings */
        post: operations["completeSetup"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/inference/harnesses": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Discover native CLIs, models and thinking levels without sending a prompt */
        post: operations["discoverHarnesses"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/inference/codex/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Check the native Codex CLI for a ChatGPT login without sending a ticket */
        post: operations["codexStatus"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/inference": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Save inference settings. Supply the latest successful testId to save unchanged settings without another model call. */
        post: operations["saveInference"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/inference/test": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Test without saving. Accept application/x-ndjson for live progress and a final result or error. */
        post: operations["testInference"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/inference/remove": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Remove stored credentials. Triage requires review until reconnected. */
        post: operations["removeInference"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/deployments/{revision}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Review versioned factory files */
        get: operations["deployment"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/repository/accounts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List available code hosts and connected accounts */
        get: operations["repositoryAccounts"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/repository/authorize": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Start repository authorization in the current admin session */
        post: operations["startRepositoryAuth"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/repository/callback": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Consume a single-use repository authorization code */
        post: operations["finishRepositoryAuth"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/repository/disconnect": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Remove the organisation's stored code host credentials */
        post: operations["disconnectRepository"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/repository/list": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** List authorized repositories for a connected host */
        post: operations["listRepositories"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/repository/test": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Verify a public or authorized repository and read its default branch */
        post: operations["testRepository"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/test": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Test project intake without saving credentials */
        post: operations["testConnection"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/projects": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create or update a project, its factory assignment, intake and repository */
        post: operations["saveProject"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/deploy": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Commit and activate a workflow for all assigned projects */
        post: operations["deploy"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/deliveries/retry": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Requeue a failed delivery at its original revision */
        post: operations["retryDelivery"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/simulate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create a simulated ticket in a project */
        post: operations["simulate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/decision": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Add context, decide a review or toggle the benchmark flag */
        post: operations["decide"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/hooks/linear/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Receive a signed Linear event for a project */
        post: operations["linearWebhook"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/hooks/github/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Receive a signed GitHub Issues event for a project */
        post: operations["githubWebhook"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: never;
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    session: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        provider: string;
                        setup: boolean;
                        demoEnabled: boolean;
                        email?: string;
                        demo?: boolean;
                        hookBase: string;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    login: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    email: string;
                    password: string;
                    setup?: boolean;
                } | {
                    /** @enum {boolean} */
                    demo: true;
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {boolean} */
                        ok: true;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    logout: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": Record<string, never>;
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {boolean} */
                        ok: true;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    state: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        org?: {
                            name: string;
                            description: string;
                            setupComplete: boolean;
                            inferenceReviewed: boolean;
                        };
                        legacyRepository?: {
                            /** @enum {string} */
                            codeForge: "github" | "gitlab";
                            owner: string;
                            name: string;
                            repositoryId?: number;
                        };
                        /** @enum {string} */
                        requiredStep?: "organisation" | "inference";
                        inference?: {
                            /** @enum {string} */
                            provider?: "native" | "codex" | "openai-compatible" | "anthropic";
                            enabled: boolean;
                            baseUrl: string;
                            model: string;
                            /** @enum {string} */
                            harness?: "codex-bundled" | "codex-path" | "codex-windows" | "codex-configured" | "claude-path" | "claude-windows";
                            thinkingLevel?: string;
                            incomplete?: boolean;
                        };
                        factories: {
                            name: string;
                            reviewAll?: boolean;
                            id: string;
                            revision: string;
                            policy?: string;
                        }[];
                        projects: {
                            name: string;
                            description?: string;
                            /** @description The single factory assigned to this project. */
                            factory: string;
                            /** @enum {string} */
                            mode: "sandbox" | "live";
                            /** @enum {string} */
                            intakeProvider?: "linear" | "github";
                            repository?: {
                                /** @enum {string} */
                                codeForge: "github" | "gitlab";
                                owner: string;
                                name: string;
                                repositoryId?: number;
                            } | null;
                            /** @description Linear team key or GitHub Issues owner/repository. */
                            teamKey: string;
                            triggers: ("issue_created" | "comment_reply" | "issue_labeled")[];
                            label?: string;
                            account?: string;
                            workspace?: string;
                            team?: string;
                            teamId?: string;
                            organisationId?: string;
                            labelId?: string;
                            id: string;
                            version: number;
                            received: number | null;
                            routingConflict?: boolean;
                        }[];
                        assignments: {
                            project: string;
                            factory: string;
                            created: number;
                            version: number;
                        }[];
                        deployments: {
                            factory: string;
                            revision: string;
                            created: number;
                        }[];
                        runs: {
                            project: string;
                            projectName: string;
                            factoryName: string;
                            version: number;
                            repository: {
                                /** @enum {string} */
                                codeForge: "github" | "gitlab";
                                owner: string;
                                name: string;
                                repositoryId?: number;
                            } | null;
                            id: number;
                            factory: string;
                            revision: string;
                            created: number;
                            identifier: string;
                            title: string;
                            description: string;
                            event: string;
                            eventId: string;
                            /** @enum {string} */
                            intakeProvider?: "linear" | "github";
                            source?: string;
                            sample?: boolean;
                            comment?: string;
                            category?: string;
                            risk?: string;
                            surfaces?: string[];
                            assessment?: {
                                model: string;
                                thinkingLevel?: string;
                                provider: string;
                                recommendation: string;
                                questions: string[];
                                reason: string;
                                tokens?: number;
                                failed: boolean;
                            } | null;
                            context?: string;
                            /** @enum {string} */
                            status: "intake" | "triage" | "review" | "context" | "accepted" | "declined";
                            reason?: string | null;
                            benchmark?: boolean;
                            history: {
                                at: number;
                                title: string;
                                detail: string;
                            }[];
                        }[];
                        deliveries: {
                            id: number;
                            factory: string;
                            revision: string;
                            project: string;
                            version: number;
                            delivery: string;
                            received: number;
                            event: string | null;
                            reason: string | null;
                            attempts: number;
                            duplicates: number;
                            /** @enum {string} */
                            status: "queued" | "processing" | "retrying" | "failed" | "ignored" | "duplicate" | "created";
                            run: number | null;
                        }[];
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    saveOrganisation: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    name: string;
                    description: string;
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {boolean} */
                        ok: true;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    confirmInference: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    inference: "saved";
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {boolean} */
                        ok: true;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    completeSetup: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    inference: "saved";
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {boolean} */
                        ok: true;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    discoverHarnesses: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": Record<string, never>;
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        harnesses: {
                            /** @enum {string} */
                            id: "codex-bundled" | "codex-path" | "codex-windows" | "codex-configured" | "claude-path" | "claude-windows";
                            /** @enum {string} */
                            status: "ready" | "signed-out" | "unavailable" | "incompatible";
                            codexDefault?: boolean;
                            models?: {
                                id: string;
                                name: string;
                                thinkingLevels: string[];
                                defaultThinkingLevel?: string;
                                isDefault?: boolean;
                            }[];
                        }[];
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    codexStatus: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": Record<string, never>;
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        signedIn: boolean;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    saveInference: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    harness: "codex-bundled" | "codex-path" | "codex-windows" | "codex-configured" | "claude-path" | "claude-windows";
                    model: string;
                    thinkingLevel?: string;
                    /** @enum {string} */
                    provider: "native";
                    /** @enum {boolean} */
                    enabled?: true;
                    testId?: string;
                } | {
                    /** @enum {string} */
                    provider: "codex";
                    /** @enum {boolean} */
                    enabled?: true;
                    model: string;
                    testId?: string;
                } | {
                    /** @enum {string} */
                    provider?: "openai-compatible" | "anthropic";
                    /** @enum {boolean} */
                    enabled?: true;
                    baseUrl: string;
                    model: string;
                    /** @description Write-only provider key. Omit to keep it for the same provider and endpoint. */
                    key?: string;
                    testId?: string;
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {boolean} */
                        ok: true;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    testInference: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    harness: "codex-bundled" | "codex-path" | "codex-windows" | "codex-configured" | "claude-path" | "claude-windows";
                    model: string;
                    thinkingLevel?: string;
                    /** @enum {string} */
                    provider: "native";
                    /** @enum {boolean} */
                    enabled?: true;
                } | {
                    /** @enum {string} */
                    provider: "codex";
                    /** @enum {boolean} */
                    enabled?: true;
                    model: string;
                } | {
                    /** @enum {string} */
                    provider?: "openai-compatible" | "anthropic";
                    /** @enum {boolean} */
                    enabled?: true;
                    baseUrl: string;
                    model: string;
                    /** @description Write-only provider key. Omit to keep it for the same provider and endpoint. */
                    key?: string;
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {boolean} */
                        ok: true;
                    };
                    "application/x-ndjson": {
                        /** @enum {string} */
                        type: "prompt";
                        /** @enum {string} */
                        text: "Reply with exactly OK.";
                    } | {
                        /** @enum {string} */
                        type: "progress";
                        /** @enum {string} */
                        stage: "account/read" | "model/list" | "thread/start" | "turn/start" | "item/agentMessage/delta" | "turn/completed" | "auth status" | "initialize" | "--print" | "result" | "request";
                    } | {
                        /** @enum {string} */
                        type: "result";
                        /** @enum {string} */
                        output: "OK";
                        tokens?: number;
                        testId: string;
                    } | {
                        /** @enum {string} */
                        type: "error";
                        message: string;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    removeInference: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": Record<string, never>;
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {boolean} */
                        ok: true;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    deployment: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                revision: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: string;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    repositoryAccounts: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {string} */
                        codeForge: "github" | "gitlab";
                        configured: boolean;
                        account?: string;
                        installUrl?: string;
                    }[];
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    startRepositoryAuth: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    codeForge: "github" | "gitlab";
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        url: string;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    finishRepositoryAuth: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    codeForge: "github" | "gitlab";
                    state: string;
                    code?: string;
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {boolean} */
                        ok: true;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    disconnectRepository: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    codeForge: "github" | "gitlab";
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        revoked: boolean;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    listRepositories: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    codeForge: "github" | "gitlab";
                    cursor?: {
                        installation: number;
                        page: number;
                    };
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        repositories: {
                            /** @enum {string} */
                            codeForge: "github" | "gitlab";
                            owner: string;
                            name: string;
                            repositoryId: number;
                            private: boolean;
                        }[];
                        next?: {
                            installation: number;
                            page: number;
                        };
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    testRepository: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    codeForge: "github" | "gitlab";
                    owner: string;
                    name: string;
                    repositoryId?: number;
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        defaultBranch: string;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    testConnection: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    name: string;
                    description?: string;
                    /** @description The single factory assigned to this project. */
                    factory: string;
                    /** @enum {string} */
                    mode: "sandbox" | "live";
                    /** @enum {string} */
                    intakeProvider?: "linear" | "github";
                    repository?: {
                        /** @enum {string} */
                        codeForge: "github" | "gitlab";
                        owner: string;
                        name: string;
                        repositoryId?: number;
                    } | null;
                    /** @description Linear team key or GitHub Issues owner/repository. */
                    teamKey: string;
                    triggers: ("issue_created" | "comment_reply" | "issue_labeled")[];
                    label?: string;
                    id: string;
                    /** @description Current project version, required when updating. */
                    version?: number;
                    /** @description Linear personal API key. Omit on update to retain. */
                    key?: string;
                    /** @description Webhook signing secret. Required when connecting a live project. */
                    secret?: string;
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        name: string;
                        description?: string;
                        /** @description The single factory assigned to this project. */
                        factory: string;
                        /** @enum {string} */
                        mode: "sandbox" | "live";
                        /** @enum {string} */
                        intakeProvider?: "linear" | "github";
                        repository?: {
                            /** @enum {string} */
                            codeForge: "github" | "gitlab";
                            owner: string;
                            name: string;
                            repositoryId?: number;
                        } | null;
                        /** @description Linear team key or GitHub Issues owner/repository. */
                        teamKey: string;
                        triggers: ("issue_created" | "comment_reply" | "issue_labeled")[];
                        label?: string;
                        account?: string;
                        workspace?: string;
                        team?: string;
                        teamId?: string;
                        organisationId?: string;
                        labelId?: string;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    saveProject: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    name: string;
                    description?: string;
                    /** @description The single factory assigned to this project. */
                    factory: string;
                    /** @enum {string} */
                    mode: "sandbox" | "live";
                    /** @enum {string} */
                    intakeProvider?: "linear" | "github";
                    repository?: {
                        /** @enum {string} */
                        codeForge: "github" | "gitlab";
                        owner: string;
                        name: string;
                        repositoryId?: number;
                    } | null;
                    /** @description Linear team key or GitHub Issues owner/repository. */
                    teamKey: string;
                    triggers: ("issue_created" | "comment_reply" | "issue_labeled")[];
                    label?: string;
                    id: string;
                    /** @description Current project version, required when updating. */
                    version?: number;
                    /** @description Linear personal API key. Omit on update to retain. */
                    key?: string;
                    /** @description Webhook signing secret. Required when connecting a live project. */
                    secret?: string;
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {boolean} */
                        ok: true;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    deploy: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    name: string;
                    reviewAll?: boolean;
                    id: string;
                    revision?: string;
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        revision: string;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    retryDelivery: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    id: number;
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {boolean} */
                        ok: true;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    simulate: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @description Project ID */
                    id: string;
                    title: string;
                    description: string;
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        id: number;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    decide: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    id: number;
                    /** @enum {string} */
                    action: "context" | "accepted" | "declined" | "benchmark" | "retriage";
                    note?: string;
                };
            };
        };
        responses: {
            /** @description Success */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {boolean} */
                        ok: true;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    linearWebhook: {
        parameters: {
            query?: never;
            header: {
                "Linear-Signature": string;
                "Linear-Delivery": string;
            };
            path: {
                /** @description Project ID */
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    [key: string]: unknown;
                };
            };
        };
        responses: {
            /** @description Acknowledged */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        received: boolean;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
    githubWebhook: {
        parameters: {
            query?: never;
            header: {
                "X-Hub-Signature-256": string;
                "X-GitHub-Delivery": string;
                "X-GitHub-Event": string;
            };
            path: {
                /** @description Project ID */
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    [key: string]: unknown;
                };
            };
        };
        responses: {
            /** @description Acknowledged */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        received: boolean;
                    };
                };
            };
            /** @description Request rejected */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        error: string;
                    };
                };
            };
        };
    };
}
