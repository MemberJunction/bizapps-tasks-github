import { ChangeDetectorRef, Directive, EventEmitter, Input, Output, inject } from '@angular/core';
import { CompositeKey, type IMetadataProvider, type UserInfo } from '@memberjunction/core';
import {
    BaseDashboardPart,
    type CompiledWidgetComponentInstance,
    type WidgetDiscoveryMetadata,
} from '@memberjunction/ng-dashboard-viewer';
import { NavigationService } from '@memberjunction/ng-shared';
import type { PrimitiveTone } from '@memberjunction/ui-primitives-core/core';

/**
 * Widget host contract derived from {@link CompiledWidgetComponentInstance.WidgetHostProps}
 * via `@memberjunction/ng-dashboard-viewer` so `@mj-biz-apps/tasks-github-ng` needs no
 * separate direct dependency on `@memberjunction/interactive-component-types`.
 */
export type TasksGitHubWidgetHostProps = NonNullable<CompiledWidgetComponentInstance['WidgetHostProps']>;
export type TasksGitHubWidgetHostSurface = TasksGitHubWidgetHostProps['surface'];
export type TasksGitHubWidgetSizeClass = TasksGitHubWidgetHostProps['sizeClass'];
export type TasksGitHubWidgetStandardSizeClass = Extract<
    TasksGitHubWidgetSizeClass,
    'sm' | 'md' | 'lg' | 'wide' | 'tall'
>;
export type TasksGitHubWidgetHostContext = TasksGitHubWidgetHostProps['hostContext'];
export type TasksGitHubWidgetJsonObject = Parameters<TasksGitHubWidgetHostProps['onSaveUserSettings']>[0];
type TasksGitHubWidgetJsonValue = TasksGitHubWidgetJsonObject[string];
export type TasksGitHubWidgetSettingsSchema = NonNullable<TasksGitHubWidgetHostProps['settingsSchema']>;
export type TasksGitHubWidgetOpenRecordRequest = Parameters<TasksGitHubWidgetHostProps['onOpenRecord']>[0];
export type TasksGitHubWidgetInvokeActionRequest = Parameters<TasksGitHubWidgetHostProps['onInvokeAction']>[0];
export type TasksGitHubWidgetInvokeActionResult = Awaited<
    ReturnType<TasksGitHubWidgetHostProps['onInvokeAction']>
>;
export type TasksGitHubWidgetNotifyRequest = Parameters<TasksGitHubWidgetHostProps['onNotify']>[0];
type WidgetHostProps = TasksGitHubWidgetHostProps;

/** Canonical MJ Tasks application name used for upward navigation intents. */
export const TASKS_GITHUB_APP_NAME = 'Tasks';

/** Canonical Open App identifier for BizApps Tasks — GitHub Extension. */
export const TASKS_GITHUB_SOURCE_APP = 'mj-bizapps-tasks-github';

/** Nav item label for the GitHub Sync console inside the Tasks application. */
export const TASKS_GITHUB_ADMIN_NAV_ITEM = 'GitHub Sync';

/** Supported host surfaces for Tasks GitHub widgets (including responsive `mobile`). */
export type TasksGitHubWidgetSurface = TasksGitHubWidgetHostSurface | 'mobile';

/**
 * Extended discovery metadata exposed on compiled BizApps Tasks GitHub widgets.
 * Satisfies MJ's canonical {@link WidgetDiscoveryMetadata} for `DiscoverCompiledWidgets`
 * while also carrying catalog metadata (`id`, `category`, `classRegistrationKey`,
 * `supportedSurfaces`, `defaultSpan`, and `sourceApp`).
 */
export interface TasksGitHubWidgetDiscoveryMetadata extends WidgetDiscoveryMetadata {  // case-violation-ok-legacy-back-compat: Legacy exported type contract (>14d) — renaming breaks consumers
    readonly id: string;
    readonly title: string;
    readonly description: string;
    readonly category: 'Tasks & GitHub';
    readonly icon: string;
    readonly kind: 'compiled-angular';
    readonly classRegistrationKey: string;
    readonly supportedSurfaces: readonly TasksGitHubWidgetSurface[];
    readonly defaultSizeClass: TasksGitHubWidgetStandardSizeClass;
    readonly defaultSpan: {
        readonly colSpan: number;
        readonly rowSpan: number;
    };
    readonly sourceApp: typeof TASKS_GITHUB_SOURCE_APP;
}

/** Semantic tone supported by `@memberjunction/ui-primitives-core/angular` widgets. */
export type TasksGitHubWidgetTone = PrimitiveTone;

/**
 * Shared abstract base class for compiled BizApps Tasks GitHub dashboard widgets.
 *
 * Extends MJ's {@link BaseDashboardPart} and implements both {@link TasksGitHubWidgetHostProps}
 * (`WidgetHostProps`) and {@link CompiledWidgetComponentInstance} so widgets render identically
 * whether mounted via `ComponentPartComponent` (`WidgetHostProps` input binding) or direct Angular inputs.
 */
@Directive()
export abstract class BaseTasksGitHubWidgetComponent
    extends BaseDashboardPart
    implements WidgetHostProps, CompiledWidgetComponentInstance
{
    private readonly navigationService = inject(NavigationService, { optional: true });
    private _widgetHostProps: TasksGitHubWidgetHostProps | null = null;
    private hasInitialized = false;
    protected isDestroyed = false;

    @Input() public componentRole: 'widget' = 'widget';
    @Input() public surface: TasksGitHubWidgetHostSurface = 'dashboard';
    @Input() public placementId = '';
    @Input() public sizeClass: TasksGitHubWidgetSizeClass = 'md';
    @Input() public hostContext: TasksGitHubWidgetHostContext = {};
    @Input() public userSettings: Readonly<TasksGitHubWidgetJsonObject> = {};
    @Input() public settingsSchema?: TasksGitHubWidgetSettingsSchema;

    @Input() public onOpenRecord: (request: TasksGitHubWidgetOpenRecordRequest) => void | Promise<void> = () =>
        undefined;
    @Input() public onInvokeAction: (
        request: TasksGitHubWidgetInvokeActionRequest,
    ) => Promise<TasksGitHubWidgetInvokeActionResult> = async () => ({
        success: false,
        message: 'No action host handler attached.',
    });
    @Input() public onNotify: (request: TasksGitHubWidgetNotifyRequest) => void = () => undefined;
    @Input() public onSaveUserSettings: (settings: TasksGitHubWidgetJsonObject) => Promise<void> | void = () =>
        undefined;

    @Input() public UserStateScope: string | null = null;
    @Output() public UserSettingsChanged: EventEmitter<TasksGitHubWidgetJsonObject> =
        new EventEmitter<TasksGitHubWidgetJsonObject>();

    /**
     * Unified P13 host contract bound by `ComponentPartComponent`. Syncs `surface`, `placementId`,
     * `sizeClass`, `hostContext`, `userSettings`, `settingsSchema`, and upward intent callbacks.
     */
    @Input()
    public set WidgetHostProps(value: TasksGitHubWidgetHostProps | null) {
        this._widgetHostProps = value;
        if (value) {
            this.componentRole = value.componentRole;
            this.surface = value.surface;
            this.placementId = value.placementId;
            this.sizeClass = value.sizeClass;
            this.hostContext = value.hostContext;
            this.userSettings = value.userSettings;
            this.settingsSchema = value.settingsSchema;
            this.onOpenRecord = value.onOpenRecord;
            this.onInvokeAction = value.onInvokeAction;
            this.onNotify = value.onNotify;
            this.onSaveUserSettings = value.onSaveUserSettings;
            if (this.hasInitialized && !this.isDestroyed) {
                void this.loadContent();
            }
        }
    }
    public get WidgetHostProps(): TasksGitHubWidgetHostProps | null {
        return this._widgetHostProps;
    }

    constructor(cdr: ChangeDetectorRef) {
        super(cdr);
    }

    /** True when hosted in a compact container (`tray`, `desktop-widget`, `companion`, `sm`, or `hostContext.isCompact`). */
    public get IsCompactSurface(): boolean {
        return (
            this.surface === 'tray' ||
            this.surface === 'desktop-widget' ||
            this.surface === 'companion' ||
            this.sizeClass === 'sm' ||
            this.hostContext?.isCompact === true
        );
    }

    protected override initialize(): void {
        this.hasInitialized = true;
        // Defer async RunViews kick-off out of synchronous ngOnInit to prevent NG0100
        queueMicrotask(() => {
            if (!this.isDestroyed) {
                void this.loadContent();
            }
        });
    }

    protected override cleanup(): void {
        this.isDestroyed = true;
    }

    /**
     * Checks whether the current user can read `entityName` on `provider`.
     * Degrades cleanly to `true` when lightweight unit-test providers omit `Entities` metadata.
     */
    protected canReadEntity(
        provider: IMetadataProvider | null | undefined,
        entityName: string,
        user?: UserInfo,
    ): boolean {
        if (!provider) {
            return false;
        }
        const entities = Array.isArray(provider.Entities) ? provider.Entities : [];
        if (entities.length === 0) {
            return true;
        }
        const entityInfo =
            typeof provider.EntityByName === 'function'
                ? provider.EntityByName(entityName)
                : entities.find((e) => e.Name === entityName);
        if (!entityInfo) {
            return false;
        }
        if (typeof entityInfo.GetUserPermisions === 'function') {
            const perms = entityInfo.GetUserPermisions(user ?? provider.CurrentUser);
            if (perms && perms.CanRead === false) {
                return false;
            }
        }
        return true;
    }

    /**
     * Resolves an integer `maxItems` cap from `WidgetHostProps.userSettings`, `userSettings`,
     * `Panel.config.props`, or `fallbackInput`, bounded cleanly to `[1, maxCap]`.
     */
    protected resolveMaxItems(defaultMax: number, fallbackInput: number, maxCap: number): number {
        const candidates: Array<TasksGitHubWidgetJsonValue | number | undefined> = [
            this._widgetHostProps?.userSettings?.['maxItems'],
            this.userSettings?.['maxItems'],
            this.readPanelPropValue('maxItems'),
            fallbackInput,
        ];
        for (const candidate of candidates) {
            if (typeof candidate === 'number' && Number.isInteger(candidate) && candidate >= 1) {
                return Math.min(candidate, maxCap);
            }
        }
        return Math.min(defaultMax, maxCap);
    }

    /**
     * Reads a trimmed string setting from `WidgetHostProps.userSettings`, `userSettings`, or `Panel.config.props`.
     */
    protected readSettingString(key: string): string | null {
        const candidates: Array<TasksGitHubWidgetJsonValue | undefined> = [
            this._widgetHostProps?.userSettings?.[key],
            this.userSettings?.[key],
            this.readPanelPropValue(key),
        ];
        for (const candidate of candidates) {
            if (typeof candidate === 'string' && candidate.trim().length > 0) {
                return candidate.trim();
            }
        }
        return null;
    }

    /**
     * Persists updated per-placement user settings through the host's `UserInfoEngine`-backed bridge
     * (never `localStorage`).
     */
    protected persistWidgetSettings(patch: TasksGitHubWidgetJsonObject): void {
        const merged: TasksGitHubWidgetJsonObject = {
            ...this.userSettings,
            ...(this._widgetHostProps?.userSettings ?? {}),
            ...patch,
        };
        this.userSettings = merged;
        if (this._widgetHostProps) {
            this._widgetHostProps = {
                ...this._widgetHostProps,
                userSettings: merged,
            };
        }
        this.UserSettingsChanged.emit(merged);
        if (this._widgetHostProps?.onSaveUserSettings) {
            void this._widgetHostProps.onSaveUserSettings(merged);
            return;
        }
        void this.onSaveUserSettings(merged);
    }

    private readPanelPropValue(key: string): TasksGitHubWidgetJsonValue | undefined {
        const config = this.Panel?.config;
        if (!config || typeof config !== 'object') {
            return undefined;
        }
        const props = config['props'];
        if (!props || typeof props !== 'object' || Array.isArray(props)) {
            return undefined;
        }
        return (props as Record<string, TasksGitHubWidgetJsonValue>)[key];
    }

    /**
     * Routes an upward open-record intent via `BaseDashboardPart.NavigationRequested`,
     * `WidgetHostProps.onOpenRecord`, or `NavigationService` fallback.
     */
    protected openEntityRecord(entityName: string, recordId: string): void {
        const trimmedId = recordId.trim();
        if (!trimmedId) {
            return;
        }
        if (this.Panel && this.NavigationRequested.observers.length > 0) {
            this.RequestOpenEntityRecord(entityName, trimmedId, 'view');
            return;
        }
        const request: TasksGitHubWidgetOpenRecordRequest = {
            entityName,
            primaryKey: [{ fieldName: 'ID', value: trimmedId }],
            openMode: 'default',
        };
        if (this._widgetHostProps?.onOpenRecord) {
            void this._widgetHostProps.onOpenRecord(request);
            return;
        }
        if (this.navigationService) {
            this.navigationService.OpenEntityRecord(entityName, CompositeKey.FromID(trimmedId));
            return;
        }
        void this.onOpenRecord(request);
    }

    /**
     * Routes an upward navigation intent to the GitHub Sync console inside the Tasks application.
     */
    protected openGitHubSyncConsole(tab?: 'repositories' | 'identity' | 'webhooks'): void {
        const queryParams = tab ? { tab } : undefined;
        if (this.Panel && this.NavigationRequested.observers.length > 0) {
            this.RequestOpenNavItem(TASKS_GITHUB_ADMIN_NAV_ITEM, TASKS_GITHUB_APP_NAME, queryParams);
            return;
        }
        if (this.navigationService) {
            void this.navigationService.SwitchToApp(TASKS_GITHUB_APP_NAME);
        }
    }
}
