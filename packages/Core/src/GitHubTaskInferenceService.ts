import { AIPromptParams } from '@memberjunction/ai-core-plus';
import { AIPromptRunner } from '@memberjunction/ai-prompts';
import { AIEngineBase } from '@memberjunction/ai-engine-base';
import {
    IMetadataProvider,
    IRunViewProvider,
    LogError,
    Metadata,
    RunView,
    UserInfo,
} from '@memberjunction/core';
import { BaseSingleton, EscapeSQLString, GetGlobalObjectStore, IsValidUUID, UUIDsEqual } from '@memberjunction/global';
import { mjBizAppsTasksTaskSchema, type mjBizAppsTasksTaskEntity } from '@mj-biz-apps/tasks-entities';
import { RunWithEntityTransaction } from './entity-transaction.js';
import { GitHubFieldOwnershipPolicy } from './GitHubFieldOwnershipPolicy.js';
import { GitHubTasksLimitsResolver, type GitHubTasksLimitsOverride } from './GitHubTasksLimits.js';
import { AssertValidUUID } from './sql-safety.js';
import type {
    IFieldSuggestionEntityRecord,
    IGitHubInferenceExtractor,
    InferenceContextInput,
    InferenceExtractionResult,
    InferredPlanningSuggestionCandidate,
    TasksOwnedPlanningFieldName,
} from './types.js';

export const TASKS_ENTITY_NAME = 'MJ_BizApps_Tasks: Tasks';
export const GITHUB_ISSUE_TASKS_FOR_INFERENCE_ENTITY = 'MJ_BizApps_Tasks_GitHub: Git Hub Issue Tasks';
export const FIELD_SUGGESTIONS_ENTITY_NAME = 'MJ: Field Suggestions';
export const CONVERSATION_TYPES_ENTITY_NAME = 'MJ: Conversation Types';
export const COMMENT_TYPES_ENTITY_NAME = 'MJ: Comment Types';
export const ENVIRONMENTS_ENTITY_NAME = 'MJ: Environments';
export const INFERENCE_PROMPT_NAME = 'GitHub Task Planning Field Inference';

interface IdRow {
    ID: string;
}

interface RawPromptJsonShape {
    suggestions?: Array<{
        field?: string;
        value?: string | number;
        confidence?: number;
        rationale?: string;
    }>;
    mentionedLogins?: string[];
}

/**
 * Valid `Task.Priority` values derived directly from the generated `MJ_BizApps_Tasks: Tasks` entity type.
 */
export type TaskPriorityValue = mjBizAppsTasksTaskEntity['Priority'];

/**
 * Structural task target accepted by `GitHubTaskInferenceService` — satisfied by
 * `mjBizAppsTasksTaskEntity` and IS-A leaf subtypes (`GitHubIssueTask`, `GitHubPullRequestTask`).
 */
export type InferableTaskTarget = Pick<
    mjBizAppsTasksTaskEntity,
    'ID' | 'DueAt' | 'HoursEstimated' | 'ParentID' | 'CategoryID'
> & {
    Priority: string | null | undefined;
};

export interface RunTaskInferenceOptions {  // case-violation-ok-legacy-back-compat: Legacy exported type contract (>14d) — renaming breaks consumers
    task: InferableTaskTarget;
    repositoryId?: string | null;
    repositoryFullName: string;
    itemKind: 'issue' | 'pull_request';
    number: number;
    title: string;
    body: string | null;
    milestoneDueAt: Date | string | null;
    structuredLogins: string[];
    contextUser: UserInfo;
    provider?: IMetadataProvider & IRunViewProvider;
    limits?: GitHubTasksLimitsOverride;
}

export interface RunTaskInferenceResult {  // case-violation-ok-legacy-back-compat: Legacy exported type contract (>14d) — renaming breaks consumers
    createdCount: number;
    supersededCount: number;
    skippedFields: string[];
    unmappedMentionLogins: string[];
    createdSuggestionIds: string[];
}

class DefaultPromptInferenceExtractor implements IGitHubInferenceExtractor {
    public async ExtractPlanningSuggestions(
        input: InferenceContextInput,
        contextUser: UserInfo,
    ): Promise<InferenceExtractionResult> {
        await AIEngineBase.Instance.Config(false, contextUser);
        const prompt = AIEngineBase.Instance.Prompts.find(
            (p) => p.Name.trim().toLowerCase() === INFERENCE_PROMPT_NAME.toLowerCase(),
        );
        if (!prompt) {
            return { suggestions: [], mentionedLogins: [], promptRunId: null };
        }

        const params = new AIPromptParams();
        params.prompt = prompt;
        params.contextUser = contextUser;
        params.data = {
            repositoryFullName: input.repositoryFullName,
            itemKind: input.itemKind,
            number: input.number,
            title: input.title,
            body: input.body,
            milestoneDueAt: input.milestoneDueAt ?? 'none',
            structuredLoginsJson: JSON.stringify(input.structuredLogins),
            candidateObjectivesJson: JSON.stringify(input.candidateObjectives),
            candidateCategoriesJson: JSON.stringify(input.candidateCategories),
        };

        const runner = new AIPromptRunner();
        const result = await runner.ExecutePrompt<RawPromptJsonShape>(params);
        if (!result.success || !result.result) {
            return {
                suggestions: [],
                mentionedLogins: [],
                promptRunId: result.promptRun?.ID ?? null,
            };
        }

        const parsedSuggestions: InferredPlanningSuggestionCandidate[] = [];
        for (const candidate of result.result.suggestions ?? []) {
            if (
                typeof candidate.field === 'string' &&
                GitHubFieldOwnershipPolicy.IsTasksOwnedPlanningField(candidate.field) &&
                (typeof candidate.value === 'string' || typeof candidate.value === 'number') &&
                typeof candidate.confidence === 'number'
            ) {
                parsedSuggestions.push({
                    field: candidate.field,
                    value: candidate.value,
                    confidence: candidate.confidence,
                    rationale: typeof candidate.rationale === 'string' ? candidate.rationale : '',
                });
            }
        }

        const mentionedLogins = Array.isArray(result.result.mentionedLogins)
            ? result.result.mentionedLogins.filter((login): login is string => typeof login === 'string')
            : [];

        return {
            suggestions: parsedSuggestions,
            mentionedLogins,
            promptRunId: result.promptRun?.ID ?? null,
        };
    }
}

export class GitHubTaskInferenceService extends BaseSingleton<GitHubTaskInferenceService> {
    private _extractor: IGitHubInferenceExtractor = new DefaultPromptInferenceExtractor();
    private _debouncedTimers = new Map<string, ReturnType<typeof setTimeout>>();
    private _inFlightDebounced = new Map<string, Promise<void>>();

    protected constructor() {
        super();
    }

    public static get Instance(): GitHubTaskInferenceService {
        const g = GetGlobalObjectStore();
        const key = '___SINGLETON__GitHubTaskInferenceService';
        if (g && g[key]) {
            return g[key] as GitHubTaskInferenceService;
        }
        return new GitHubTaskInferenceService();
    }

    public SetExtractor(extractor: IGitHubInferenceExtractor): void {
        this._extractor = extractor;
    }

    public ResetExtractor(): void {
        this._extractor = new DefaultPromptInferenceExtractor();
    }

    /**
     * Queues a debounced background inference run per Task ID so rapid webhook edits
     * coalesce into a single background LLM run without holding the HTTP response open.
     */
    public QueueDebouncedInference(options: RunTaskInferenceOptions, debounceMs?: number): void {
        const inferenceLimits = GitHubTasksLimitsResolver.GetLimits({ override: options.limits }).Inference;
        const effectiveDebounceMs =
            typeof debounceMs === 'number' && Number.isFinite(debounceMs) && debounceMs >= 0
                ? Math.trunc(debounceMs)
                : inferenceLimits.DebounceMs;
        const key = options.task.ID.toLowerCase();
        const existingTimer = this._debouncedTimers.get(key);
        if (existingTimer) {
            clearTimeout(existingTimer);
        }
        const timer = setTimeout(() => {
            this._debouncedTimers.delete(key);
            const runPromise = this.InferTaskPlanningFields(options)
                .then(() => undefined)
                .catch((err) => {
                    LogError(err instanceof Error ? err : new Error(String(err)));
                })
                .finally(() => {
                    this._inFlightDebounced.delete(key);
                });
            this._inFlightDebounced.set(key, runPromise);
        }, effectiveDebounceMs);
        this._debouncedTimers.set(key, timer);
    }

    /**
     * Waits for any currently running debounced inference tasks to settle.
     */
    public async FlushDebouncedInferences(): Promise<void> {
        await Promise.all(Array.from(this._inFlightDebounced.values()));
    }

    /**
     * Proposes `MJ: Field Suggestions` strictly for Tasks-owned planning fields on a GitHub-backed Task.
     * Structured GitHub fields (MilestoneDueAt, structured assignees/reviewers) and already-populated
     * human planning fields always win and are never overwritten.
     */
    public async InferTaskPlanningFields(options: RunTaskInferenceOptions): Promise<RunTaskInferenceResult> {
        const {
            task,
            repositoryId,
            repositoryFullName,
            itemKind,
            number,
            title,
            body,
            milestoneDueAt,
            structuredLogins,
            contextUser,
            provider,
        } = options;

        const cleanBody = (body ?? '').trim();
        if (!title.trim() && !cleanBody) {
            return {
                createdCount: 0,
                supersededCount: 0,
                skippedFields: [],
                unmappedMentionLogins: [],
                createdSuggestionIds: [],
            };
        }

        const inferenceLimits = GitHubTasksLimitsResolver.GetLimits({ override: options.limits }).Inference;
        const md = provider ?? Metadata.Provider;
        const rv = provider ? RunView.FromMetadataProvider(provider) : new RunView();

        let candidateObjectives: Array<{ id: string; name: string }> = [];
        let candidateCategories: Array<{ id: string; name: string }> = [];

        if (repositoryId && IsValidUUID(repositoryId)) {
            const cleanRepoId = AssertValidUUID(repositoryId, 'repositoryId');
            const [objectivesResult, categoriesResult] = await rv.RunViews([
                {
                    EntityName: GITHUB_ISSUE_TASKS_FOR_INFERENCE_ENTITY,
                    ExtraFilter: `RepositoryID = '${EscapeSQLString(cleanRepoId)}' AND Status IN ('Open', 'InProgress')`,
                    Fields: ['ID', 'Name'],
                    MaxRows: inferenceLimits.CandidateObjectivesMaxRows,
                    ResultType: 'simple',
                },
                {
                    EntityName: 'MJ_BizApps_Tasks: Task Categories',
                    ExtraFilter: `IsActive = 1`,
                    Fields: ['ID', 'Name'],
                    MaxRows: inferenceLimits.CandidateCategoriesMaxRows,
                    ResultType: 'simple',
                },
            ], contextUser);

            candidateObjectives = (objectivesResult?.Results as Array<{ ID: string; Name?: string }> | undefined ?? [])
                .filter((o) => !UUIDsEqual(o.ID, task.ID) && typeof o.Name === 'string' && o.Name.trim().length > 0)
                .map((o) => ({ id: o.ID, name: o.Name as string }));
            candidateCategories = (categoriesResult?.Results as Array<{ ID: string; Name: string }> | undefined ?? [])
                .map((c) => ({ id: c.ID, name: c.Name }));
        } else {
            const categoriesResult = await rv.RunView<{ ID: string; Name: string }>(
                {
                    EntityName: 'MJ_BizApps_Tasks: Task Categories',
                    ExtraFilter: `IsActive = 1`,
                    Fields: ['ID', 'Name'],
                    MaxRows: inferenceLimits.CandidateCategoriesMaxRows,
                    ResultType: 'simple',
                },
                contextUser,
            );
            candidateCategories = (categoriesResult.Results ?? []).map((c) => ({ id: c.ID, name: c.Name }));
        }

        const normalizedMilestoneDue = milestoneDueAt instanceof Date
            ? milestoneDueAt.toISOString()
            : (typeof milestoneDueAt === 'string' && milestoneDueAt.trim().length > 0 ? milestoneDueAt.trim() : null);

        const extraction = await this._extractor.ExtractPlanningSuggestions(
            {
                repositoryFullName,
                itemKind,
                number,
                title,
                body: cleanBody,
                milestoneDueAt: normalizedMilestoneDue,
                structuredLogins,
                candidateObjectives,
                candidateCategories,
            },
            contextUser,
            md,
        );

        const structuredLower = new Set(structuredLogins.map((l) => l.trim().toLowerCase()));
        const unmappedMentionLogins = extraction.mentionedLogins
            .map((l) => l.replace(/^@/, '').trim())
            .filter((l) => l.length > 0 && !structuredLower.has(l.toLowerCase()));

        const skippedFields: string[] = [];
        const eligibleCandidates: InferredPlanningSuggestionCandidate[] = [];

        for (const candidate of extraction.suggestions) {
            if (!GitHubFieldOwnershipPolicy.IsTasksOwnedPlanningField(candidate.field)) {
                skippedFields.push(candidate.field);
                continue;
            }
            if (candidate.confidence < inferenceLimits.MinSuggestionConfidence || candidate.confidence > 1) {
                skippedFields.push(candidate.field);
                continue;
            }
            if (
                !this.isFieldEligibleForSuggestion(
                    task,
                    candidate.field,
                    candidate.value,
                    normalizedMilestoneDue,
                    candidateObjectives,
                    candidateCategories,
                )
            ) {
                skippedFields.push(candidate.field);
                continue;
            }
            eligibleCandidates.push(candidate);
        }

        if (eligibleCandidates.length === 0) {
            return {
                createdCount: 0,
                supersededCount: 0,
                skippedFields,
                unmappedMentionLogins,
                createdSuggestionIds: [],
            };
        }

        const tasksEntityInfo = md.EntityByName(TASKS_ENTITY_NAME);
        if (!tasksEntityInfo) {
            throw new Error(`Entity metadata not found for '${TASKS_ENTITY_NAME}'`);
        }

        const ids = await this.resolveCommentSuggestionMetadataIds(rv, contextUser);
        const pendingByField = await this.loadPendingSuggestionsForFields(
            tasksEntityInfo.ID,
            task.ID,
            eligibleCandidates.map((c) => c.field),
            contextUser,
            rv,
        );
        const { supersededCount, createdSuggestionIds } = await RunWithEntityTransaction(md, async () => {
            let localSupersededCount = 0;
            const localCreatedIds: string[] = [];

            for (const candidate of eligibleCandidates) {
                const preloadedPending = pendingByField.get(candidate.field) ?? [];
                localSupersededCount += await this.supersedePendingSuggestionRows(
                    preloadedPending,
                    contextUser,
                    md,
                );

                const suggestion = await md.GetEntityObject<IFieldSuggestionEntityRecord>(
                    FIELD_SUGGESTIONS_ENTITY_NAME,
                    contextUser,
                );
                suggestion.NewRecord();
                suggestion.UserID = contextUser.ID;
                suggestion.EnvironmentID = ids.environmentId;
                suggestion.TypeID = ids.commentConversationTypeId;
                suggestion.CommentTypeID = ids.fieldSuggestionCommentTypeId;
                suggestion.Name = `Suggested ${candidate.field} for #${number}`;
                suggestion.Description = candidate.rationale || `Inferred ${candidate.field} from GitHub ${itemKind} #${number}.`;
                suggestion.Status = 'Available';
                suggestion.ApplicationScope = 'Global';
                suggestion.IsArchived = false;
                suggestion.IsPinned = false;
                suggestion.IsResolved = false;
                suggestion.LinkedEntityID = tasksEntityInfo.ID;
                suggestion.LinkedRecordID = task.ID;
                suggestion.AnchorType = 'Field';
                suggestion.AnchorKey = candidate.field;
                suggestion.SuggestedValue = this.serializeSuggestedValue(candidate.field, candidate.value);
                suggestion.Confidence = Number(candidate.confidence.toFixed(4));
                suggestion.Source = 'LLM';
                suggestion.Outcome = null;
                if (typeof extraction.promptRunId === 'string' && IsValidUUID(extraction.promptRunId)) {
                    suggestion.AIPromptRunID = extraction.promptRunId;
                }

                const saved = await suggestion.Save();
                if (!saved) {
                    const errMsg = suggestion.LatestResult?.CompleteMessage ?? 'Unknown save error';
                    LogError(`Failed saving MJ: Field Suggestions for '${candidate.field}': ${errMsg}`);
                    throw new Error(`Failed saving MJ: Field Suggestions for '${candidate.field}': ${errMsg}`);
                }
                localCreatedIds.push(suggestion.ID);
            }

            return {
                supersededCount: localSupersededCount,
                createdSuggestionIds: localCreatedIds,
            };
        });

        return {
            createdCount: createdSuggestionIds.length,
            supersededCount,
            skippedFields,
            unmappedMentionLogins,
            createdSuggestionIds,
        };
    }

    /**
     * Marks any pending (`Outcome IS NULL AND IsResolved = 0`) Field Suggestions on a specific
     * `(entityId, recordId, fieldName)` anchor as `Superseded`.
     */
    public async SupersedePendingSuggestionsForField(
        linkedEntityId: string,
        linkedRecordId: string,
        fieldName: string,
        contextUser: UserInfo,
        provider?: IMetadataProvider,
        runView?: RunView,
    ): Promise<number> {
        const cleanEntityId = AssertValidUUID(linkedEntityId, 'linkedEntityId');
        const cleanRecordId = AssertValidUUID(linkedRecordId, 'linkedRecordId');
        const safeField = EscapeSQLString(fieldName);

        const md = provider ?? Metadata.Provider;
        const rv = runView ?? new RunView();

        const pendingResult = await rv.RunView<IFieldSuggestionEntityRecord>(
            {
                EntityName: FIELD_SUGGESTIONS_ENTITY_NAME,
                ExtraFilter:
                    `LinkedEntityID = '${cleanEntityId}' ` +
                    `AND LinkedRecordID = '${cleanRecordId}' ` +
                    `AND AnchorType = 'Field' ` +
                    `AND AnchorKey = '${safeField}' ` +
                    `AND Outcome IS NULL AND IsResolved = 0`,
                ResultType: 'entity_object',
            },
            contextUser,
        );

        if (!pendingResult.Success) {
            throw new Error(`Failed querying pending Field Suggestions: ${pendingResult.ErrorMessage}`);
        }

        const pendingRows = pendingResult.Results ?? [];
        return this.supersedePendingSuggestionRows(pendingRows, contextUser, md);
    }

    private async loadPendingSuggestionsForFields(
        linkedEntityId: string,
        linkedRecordId: string,
        fields: readonly string[],
        contextUser: UserInfo,
        rv: RunView,
    ): Promise<Map<string, IFieldSuggestionEntityRecord[]>> {
        const result = new Map<string, IFieldSuggestionEntityRecord[]>();
        const uniqueFields = Array.from(new Set(fields));
        if (uniqueFields.length === 0) {
            return result;
        }
        const cleanEntityId = AssertValidUUID(linkedEntityId, 'linkedEntityId');
        const cleanRecordId = AssertValidUUID(linkedRecordId, 'linkedRecordId');
        const batchParams = uniqueFields.map((fieldName) => ({
            EntityName: FIELD_SUGGESTIONS_ENTITY_NAME,
            ExtraFilter:
                `LinkedEntityID = '${cleanEntityId}' ` +
                `AND LinkedRecordID = '${cleanRecordId}' ` +
                `AND AnchorType = 'Field' ` +
                `AND AnchorKey = '${EscapeSQLString(fieldName)}' ` +
                `AND Outcome IS NULL AND IsResolved = 0`,
            ResultType: 'entity_object' as const,
        }));

        const batchResults = await rv.RunViews(batchParams, contextUser);
        for (let i = 0; i < uniqueFields.length; i++) {
            const viewRes = batchResults[i];
            if (!viewRes?.Success) {
                throw new Error(`Failed querying pending Field Suggestions: ${viewRes?.ErrorMessage ?? 'unknown error'}`);
            }
            result.set(
                uniqueFields[i],
                (viewRes.Results as IFieldSuggestionEntityRecord[] | undefined) ?? [],
            );
        }
        return result;
    }

    private async supersedePendingSuggestionRows(
        pendingRows: readonly IFieldSuggestionEntityRecord[],
        contextUser: UserInfo,
        md: IMetadataProvider,
    ): Promise<number> {
        if (pendingRows.length === 0) {
            return 0;
        }

        return RunWithEntityTransaction(md, async () => {
            let count = 0;
            for (const existing of pendingRows) {
                existing.Outcome = 'Superseded';
                existing.IsResolved = true;
                existing.ResolvedByUserID = contextUser.ID;
                existing.ResolvedAt = new Date();
                const saved = await existing.Save();
                if (saved) {
                    count += 1;
                    continue;
                }
                const entityCopy = await md.GetEntityObject<IFieldSuggestionEntityRecord>(
                    FIELD_SUGGESTIONS_ENTITY_NAME,
                    contextUser,
                );
                const loaded = await entityCopy.Load(existing.ID);
                if (!loaded) {
                    LogError(`Failed reloading Field Suggestion '${existing.ID}' during supersede retry`);
                    continue;
                }
                entityCopy.Outcome = 'Superseded';
                entityCopy.IsResolved = true;
                entityCopy.ResolvedByUserID = contextUser.ID;
                entityCopy.ResolvedAt = new Date();
                const retrySaved = await entityCopy.Save();
                if (!retrySaved) {
                    const msg = `Failed superseding Field Suggestion '${existing.ID}': ${entityCopy.LatestResult?.CompleteMessage ?? 'save failed'}`;
                    LogError(msg);
                    throw new Error(msg);
                }
                count += 1;
            }
            return count;
        });
    }

    private isFieldEligibleForSuggestion(
        task: InferableTaskTarget,
        field: TasksOwnedPlanningFieldName,
        value: string | number,
        milestoneDueAt: string | null,
        candidateObjectives: Array<{ id: string; name: string }>,
        candidateCategories: Array<{ id: string; name: string }>,
    ): boolean {
        switch (field) {
            case 'DueAt': {
                if (milestoneDueAt != null || task.DueAt != null) {
                    return false;
                }
                if (typeof value !== 'string') return false;
                const parsed = Date.parse(value);
                return !Number.isNaN(parsed);
            }
            case 'HoursEstimated': {
                if (task.HoursEstimated != null) {
                    return false;
                }
                const num = typeof value === 'number' ? value : Number(value);
                return Number.isFinite(num) && num > 0;
            }
            case 'ParentID': {
                if (task.ParentID != null) {
                    return false;
                }
                return (
                    typeof value === 'string'
                    && IsValidUUID(value)
                    && !UUIDsEqual(value, task.ID)
                    && candidateObjectives.some((o) => UUIDsEqual(o.id, value))
                );
            }
            case 'CategoryID': {
                if (task.CategoryID != null) {
                    return false;
                }
                return (
                    typeof value === 'string'
                    && IsValidUUID(value)
                    && candidateCategories.some((c) => UUIDsEqual(c.id, value))
                );
            }
            case 'Priority': {
                if (task.Priority != null && String(task.Priority).trim().length > 0) {
                    return false;
                }
                return typeof value === 'string' && this.isValidTaskPriority(value);
            }
            default: {
                const _exhaustive: never = field;
                return _exhaustive;
            }
        }
    }

    private isValidTaskPriority(value: string): value is TaskPriorityValue {
        return mjBizAppsTasksTaskSchema.shape.Priority.safeParse(value).success;
    }

    private serializeSuggestedValue(field: TasksOwnedPlanningFieldName, value: string | number): string {
        if (field === 'HoursEstimated') {
            const num = typeof value === 'number' ? value : Number(value);
            return JSON.stringify(num);
        }
        return JSON.stringify(String(value));
    }

    private async resolveCommentSuggestionMetadataIds(
        rv: RunView,
        contextUser: UserInfo,
    ): Promise<{
        environmentId: string;
        commentConversationTypeId: string;
        fieldSuggestionCommentTypeId: string;
    }> {
        const [envRes, convTypeRes, commentTypeRes] = await rv.RunViews([
            {
                EntityName: ENVIRONMENTS_ENTITY_NAME,
                Fields: ['ID'],
                MaxRows: 1,
                ResultType: 'simple',
            },
            {
                EntityName: CONVERSATION_TYPES_ENTITY_NAME,
                ExtraFilter: `Code = 'COMMENT'`,
                Fields: ['ID'],
                MaxRows: 1,
                ResultType: 'simple',
            },
            {
                EntityName: COMMENT_TYPES_ENTITY_NAME,
                ExtraFilter: `Code = 'FIELD_SUGGESTION'`,
                Fields: ['ID'],
                MaxRows: 1,
                ResultType: 'simple',
            },
        ], contextUser);

        const envRows = (envRes?.Results as IdRow[] | undefined) ?? [];
        const convRows = (convTypeRes?.Results as IdRow[] | undefined) ?? [];
        const commentRows = (commentTypeRes?.Results as IdRow[] | undefined) ?? [];

        if (envRows.length === 0) {
            throw new Error(`No MJ: Environments record found for Field Suggestion creation`);
        }
        if (convRows.length === 0) {
            throw new Error(`No MJ: Conversation Types record with Code='COMMENT' found`);
        }
        if (commentRows.length === 0) {
            throw new Error(`No MJ: Comment Types record with Code='FIELD_SUGGESTION' found`);
        }

        return {
            environmentId: envRows[0].ID,
            commentConversationTypeId: convRows[0].ID,
            fieldSuggestionCommentTypeId: commentRows[0].ID,
        };
    }
}
