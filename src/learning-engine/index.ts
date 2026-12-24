/**
 * Adaptive learning engine — public TypeScript foundation.
 * Pure domain layer: no React, DOM, Electron or database imports.
 * The optional React adapter lives in `react/useInteractionTracker.ts` and is
 * intentionally not re-exported here.
 */
export * from './types/Identifiers';
export * from './types/LearningObjective';
export * from './types/StudentLearningProfile';
export * from './types/PerformanceRecord';
export * from './types/ActivityTrial';
export * from './types/InteractionEvent';
export * from './types/TrackingEvent';
export * from './types/StimulusEvent';
export * from './types/StimulusTracking';
export * from './types/AdaptationDecision';
export * from './types/LearningSession';

export * from './config/RuleConfig';
export * from './config/EngineConfig';
export * from './config/TrackingConfig';
export * from './config/StimulusTrackingConfig';

export * from './core/SessionManager';
export * from './core/LearningEngine';

export * from './tracking/EventBuffer';
export * from './tracking/InteractionTracker';
export * from './tracking/PerformanceTracker';
export * from './tracking/StimulusTracker';
export * from './tracking/AudioTracker';
export * from './tracking/PresentationTracker';

export * from './decision/DecisionTypes';
export * from './decision/DecisionRuleConfig';
export * from './decision/DecisionPriority';
export * from './decision/DecisionRules';
export * from './decision/DecisionHistory';
export * from './decision/DecisionEngine';
export * from './curriculum';
export * from './templates';
export * from './performance';
export * from './adaptations';
