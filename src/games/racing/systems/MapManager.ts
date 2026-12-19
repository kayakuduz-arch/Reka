import * as THREE from 'three';
import {
  getTrackSpec,
  pickRandomTrackExcludingRecent,
  TRACKS_CATALOG,
} from '../catalog/tracksCatalog';
import {
  ProceduralTrackBuilder,
  type BuiltTrackScene,
} from '../mesh/ProceduralTrackBuilder';
import type { GraphicsQuality, TimeOfDayType, TrackSpec, WeatherType } from '../types';

/**
 * MapManager — 20 büyük 3B haritanın sahne yaşam döngüsünü, son oynanan 3 pistin
 * rastgele seçimden geçici olarak çıkarılmasını ve pist üzerindeki hareketli
 * tehlikelerin (yük trenleri, hareketli platformlar, trafik) animasyonunu yönetir.
 */
export class MapManager {
  private currentBuilt: BuiltTrackScene | null = null;
  private recentTracks: string[] = [];

  setRecentTracks(trackIds: string[]): void {
    this.recentTracks = (trackIds || []).slice(0, 3);
  }

  recordPlayedTrack(trackId: string): string[] {
    this.recentTracks = [trackId, ...this.recentTracks.filter((id) => id !== trackId)].slice(0, 3);
    return this.recentTracks;
  }

  pickRandomTrack(): TrackSpec {
    return pickRandomTrackExcludingRecent(this.recentTracks);
  }

  getAllTracks(): TrackSpec[] {
    return TRACKS_CATALOG;
  }

  loadTrackIntoScene(params: {
    scene: THREE.Scene;
    renderer: THREE.WebGLRenderer;
    trackId: string;
    quality: GraphicsQuality;
    weather?: WeatherType;
    timeOfDay?: TimeOfDayType;
  }): BuiltTrackScene {
    this.unloadCurrentTrack(params.scene);

    const spec = getTrackSpec(params.trackId);
    const effWeather = params.weather ?? spec.defaultWeather;
    const effTime = params.timeOfDay ?? spec.defaultTimeOfDay;

    const built = ProceduralTrackBuilder.build(
      params.renderer,
      spec,
      params.quality,
      effWeather,
      effTime
    );

    params.scene.environment = built.envTexture;
    const fogDensity =
      effWeather === 'fog'
        ? spec.palette.fogDensity * 2.1
        : effWeather === 'storm'
          ? spec.palette.fogDensity * 1.65
          : spec.palette.fogDensity;
    params.scene.fog = new THREE.FogExp2(new THREE.Color(spec.palette.fogColor), fogDensity);

    params.scene.add(built.group);
    this.currentBuilt = built;
    return built;
  }

  updateAnimatedHazards(timeSec: number): void {
    if (!this.currentBuilt) return;
    const sampler = this.currentBuilt.sampler;

    for (const hz of this.currentBuilt.animatedHazards) {
      if (hz.kind === 'moving_train' || hz.kind === 'moving_platform') {
        const offset = Math.sin(timeSec * hz.speed) * hz.amplitude;
        hz.mesh.position
          .copy(hz.basePos)
          .addScaledVector(hz.binormal, offset);
      } else if (hz.kind === 'traffic_drone') {
        const nextT = (hz.t + (timeSec * hz.speed) / sampler.spec.lengthMeters) % 1;
        const f = sampler.getFrameAt(nextT);
        hz.mesh.position
          .copy(f.position)
          .addScaledVector(f.binormal, 3.8)
          .add(new THREE.Vector3(0, 0.7, 0));
        hz.mesh.rotation.y = Math.atan2(f.tangent.x, f.tangent.z);
      }
    }
  }

  unloadCurrentTrack(scene?: THREE.Scene): void {
    if (!this.currentBuilt) return;
    if (scene) {
      scene.remove(this.currentBuilt.group);
    }
    this.currentBuilt.dispose();
    this.currentBuilt = null;
  }
}
