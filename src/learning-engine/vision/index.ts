// Task 8B — public barrel for the vision engine.
export * from './VisionTypes';
export * from './frameCapture';
export * from './assetPaths';
export * from './stimulusSync';
export * from './VisionConfig';
export * from './HeadPoseEstimator';
export * from './MovementTracker';
export * from './ObservationQuality';
export * from './ObservationAggregator';
export * from './StimulusAssociation';
export * from './VisionPermissionManager';
export { CameraManager } from './CameraManager';
export { FaceLandmarkerService } from './FaceLandmarkerService';
export { LiveCameraSession, frameToSamples, stimulusWindow } from './LiveCameraSession';
export { WorkerLandmarker } from './WorkerLandmarker';
