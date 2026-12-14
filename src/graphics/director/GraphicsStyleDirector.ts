import type { GraphicsCapabilitiesReport } from '../GraphicsCapabilityDetector';
import type { ArtisticStyleMode, GraphicsProfileId } from '../GraphicsProfileManager';
import type { DirectorStyleDirectives, DirectorVisualProfile } from './DirectorState';

export class GraphicsStyleDirector {
  public mapProfileToArtisticStyle(profile: DirectorVisualProfile): ArtisticStyleMode {
    switch (profile) {
      case 'retro_ps1':
        return 'retro_ps1';
      case 'cinematic_max':
        return 'stylized_next_gen';
      case 'realistic_evolution':
      default:
        return 'cinematic_realism';
    }
  }

  public mapArtisticStyleToProfile(style: ArtisticStyleMode): DirectorVisualProfile {
    switch (style) {
      case 'retro_ps1':
        return 'retro_ps1';
      case 'stylized_next_gen':
        return 'cinematic_max';
      case 'cinematic_realism':
      default:
        return 'realistic_evolution';
    }
  }

  public resolveStyleDirectives(
    profile: DirectorVisualProfile,
    caps: GraphicsCapabilitiesReport,
    adaptiveStepLevel: number,
    autoManageEnabled: boolean
  ): DirectorStyleDirectives {
    const isSoftwareOrLow =
      caps.isSoftwareRenderer || !caps.webgl2Supported || caps.capabilityTier === 'low';
    const isFlagship = caps.capabilityTier === 'flagship' && !caps.isMobileViewport;

    if (profile === 'retro_ps1') {
      return {
        profile,
        artisticStyle: 'retro_ps1',
        recommendedBaseProfile: 'compatibility',
        fogDensityMultiplier: 1.55,
        bloomScale: 0,
        toneMappingExposure: 1.05,
        keyLightIntensity: 1.85,
        hemiLightIntensity: 0.78,
        rimLightIntensity: 1.55,
        shadowMapCap: 256,
        lodDistanceBias: 0.72,
        worldDetailCap: 'low',
        maxInstancedProps: Math.max(12, 24 - adaptiveStepLevel * 2),
        maxParticleCount: Math.max(24, 48 - adaptiveStepLevel * 4),
        maxTextureResolution: 256,
      };
    }

    if (profile === 'cinematic_max') {
      const recommendedBaseProfile: GraphicsProfileId = autoManageEnabled
        ? 'auto'
        : isSoftwareOrLow
          ? 'enhanced'
          : isFlagship
            ? 'neural_max'
            : 'cinematic';

      const stepFactor = Math.max(0.45, 1 - adaptiveStepLevel * 0.11);
      const propCap = isSoftwareOrLow ? 28 : caps.isMobileViewport ? 48 : 78;
      const particleCap = isSoftwareOrLow ? 50 : caps.isMobileViewport ? 110 : 180;

      return {
        profile,
        artisticStyle: 'stylized_next_gen',
        recommendedBaseProfile,
        fogDensityMultiplier: 1.08,
        bloomScale: isSoftwareOrLow ? 0 : Number((1.15 * stepFactor).toFixed(2)),
        toneMappingExposure: 1.24,
        keyLightIntensity: 2.35,
        hemiLightIntensity: 0.88,
        rimLightIntensity: 2.6,
        shadowMapCap: isSoftwareOrLow ? 512 : caps.isMobileViewport ? 1024 : 2048,
        lodDistanceBias: Number((1.22 * stepFactor).toFixed(2)),
        worldDetailCap:
          adaptiveStepLevel >= 3 || isSoftwareOrLow
            ? 'medium'
            : caps.isMobileViewport
              ? 'high'
              : 'ultra',
        maxInstancedProps: Math.max(18, Math.round(propCap * stepFactor)),
        maxParticleCount: Math.max(28, Math.round(particleCap * stepFactor)),
        maxTextureResolution: isSoftwareOrLow ? 512 : 1024,
      };
    }

    // REALISTIC EVOLUTION (balanced default honoring authentic PBR biological skin & world)
    const stepFactor = Math.max(0.5, 1 - adaptiveStepLevel * 0.1);
    const propCap = isSoftwareOrLow ? 22 : caps.isMobileViewport ? 40 : 62;
    const particleCap = isSoftwareOrLow ? 42 : caps.isMobileViewport ? 95 : 145;

    return {
      profile: 'realistic_evolution',
      artisticStyle: 'cinematic_realism',
      recommendedBaseProfile: autoManageEnabled ? 'auto' : isSoftwareOrLow ? 'compatibility' : 'ultra',
      fogDensityMultiplier: 1.0,
      bloomScale: isSoftwareOrLow ? 0 : Number((1.0 * stepFactor).toFixed(2)),
      toneMappingExposure: 1.15,
      keyLightIntensity: 2.1,
      hemiLightIntensity: 0.84,
      rimLightIntensity: 2.15,
      shadowMapCap: isSoftwareOrLow ? 512 : 1024,
      lodDistanceBias: Number((1.0 * stepFactor).toFixed(2)),
      worldDetailCap:
        adaptiveStepLevel >= 3 || isSoftwareOrLow ? 'low' : caps.isMobileViewport ? 'medium' : 'high',
      maxInstancedProps: Math.max(14, Math.round(propCap * stepFactor)),
      maxParticleCount: Math.max(24, Math.round(particleCap * stepFactor)),
      maxTextureResolution: isSoftwareOrLow ? 256 : 512,
    };
  }
}
