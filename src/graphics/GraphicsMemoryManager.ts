import * as THREE from 'three';

export interface GraphicsMemorySnapshot {
  trackedGeometries: number;
  trackedMaterials: number;
  trackedTextures: number;
  trackedRenderTargets: number;
  trackedBlobUrls: number;
  disposedTotalCount: number;
  jsHeapUsedMb: number | null;
  jsHeapLimitMb: number | null;
}

interface ResourceEntry<T> {
  resource: T;
  refCount: number;
  tag?: string;
}

export class GraphicsMemoryManager {
  private geometries = new Map<string, ResourceEntry<THREE.BufferGeometry>>();
  private materials = new Map<string, ResourceEntry<THREE.Material>>();
  private textures = new Map<string, ResourceEntry<THREE.Texture>>();
  private renderTargets = new Map<string, ResourceEntry<THREE.WebGLRenderTarget>>();
  private blobUrls = new Set<string>();
  private disposedTotalCount = 0;

  public trackGeometry(geo: THREE.BufferGeometry | null | undefined, tag?: string): void {
    if (!geo) return;
    const key = geo.uuid;
    const existing = this.geometries.get(key);
    if (existing) {
      existing.refCount += 1;
    } else {
      this.geometries.set(key, { resource: geo, refCount: 1, tag });
    }
  }

  public releaseGeometry(geo: THREE.BufferGeometry | null | undefined): void {
    if (!geo) return;
    const key = geo.uuid;
    const existing = this.geometries.get(key);
    if (!existing) {
      geo.dispose();
      this.disposedTotalCount += 1;
      return;
    }
    existing.refCount -= 1;
    if (existing.refCount <= 0) {
      existing.resource.dispose();
      this.geometries.delete(key);
      this.disposedTotalCount += 1;
    }
  }

  public trackMaterial(mat: THREE.Material | null | undefined, tag?: string): void {
    if (!mat) return;
    const key = mat.uuid;
    const existing = this.materials.get(key);
    if (existing) {
      existing.refCount += 1;
    } else {
      this.materials.set(key, { resource: mat, refCount: 1, tag });
    }
  }

  public releaseMaterial(mat: THREE.Material | null | undefined): void {
    if (!mat) return;
    const key = mat.uuid;
    const existing = this.materials.get(key);
    if (!existing) {
      mat.dispose();
      this.disposedTotalCount += 1;
      return;
    }
    existing.refCount -= 1;
    if (existing.refCount <= 0) {
      existing.resource.dispose();
      this.materials.delete(key);
      this.disposedTotalCount += 1;
    }
  }

  public trackTexture(tex: THREE.Texture | null | undefined, tag?: string): void {
    if (!tex) return;
    const key = tex.uuid;
    const existing = this.textures.get(key);
    if (existing) {
      existing.refCount += 1;
    } else {
      this.textures.set(key, { resource: tex, refCount: 1, tag });
    }
  }

  public releaseTexture(tex: THREE.Texture | null | undefined): void {
    if (!tex) return;
    const key = tex.uuid;
    const existing = this.textures.get(key);
    if (!existing) {
      tex.dispose();
      this.disposedTotalCount += 1;
      return;
    }
    existing.refCount -= 1;
    if (existing.refCount <= 0) {
      existing.resource.dispose();
      this.textures.delete(key);
      this.disposedTotalCount += 1;
    }
  }

  public trackRenderTarget(target: THREE.WebGLRenderTarget | null | undefined, tag?: string): void {
    if (!target) return;
    const key = target.texture?.uuid || `rt_${this.renderTargets.size + 1}`;
    const existing = this.renderTargets.get(key);
    if (existing) {
      existing.refCount += 1;
    } else {
      this.renderTargets.set(key, { resource: target, refCount: 1, tag });
    }
  }

  public releaseRenderTarget(target: THREE.WebGLRenderTarget | null | undefined): void {
    if (!target) return;
    for (const [key, entry] of this.renderTargets.entries()) {
      if (entry.resource === target) {
        entry.refCount -= 1;
        if (entry.refCount <= 0) {
          entry.resource.dispose();
          this.renderTargets.delete(key);
          this.disposedTotalCount += 1;
        }
        return;
      }
    }
    target.dispose();
    this.disposedTotalCount += 1;
  }

  public trackObjectTree(obj: THREE.Object3D | null | undefined, tag?: string): void {
    if (!obj) return;
    obj.traverse((child) => {
      const maybeMesh = child as THREE.Mesh;
      if (maybeMesh.geometry) {
        this.trackGeometry(maybeMesh.geometry, tag);
      }
      const rawMat = (maybeMesh as { material?: THREE.Material | THREE.Material[] }).material;
      if (rawMat) {
        const mats = Array.isArray(rawMat) ? rawMat : [rawMat];
        for (const m of mats) {
          if (!m) continue;
          this.trackMaterial(m, tag);
          const rec = m as unknown as Record<string, unknown>;
          for (const key of [
            'map',
            'roughnessMap',
            'metalnessMap',
            'bumpMap',
            'normalMap',
            'emissiveMap',
            'aoMap',
            'alphaMap',
          ]) {
            const val = rec[key];
            if (val && typeof val === 'object' && 'isTexture' in val) {
              this.trackTexture(val as THREE.Texture, tag);
            }
          }
        }
      }
    });
  }

  public releaseObjectTree(obj: THREE.Object3D | null | undefined): void {
    if (!obj) return;
    obj.traverse((child) => {
      const maybeMesh = child as THREE.Mesh;
      if (maybeMesh.geometry) {
        this.releaseGeometry(maybeMesh.geometry);
      }
      const rawMat = (maybeMesh as { material?: THREE.Material | THREE.Material[] }).material;
      if (rawMat) {
        const mats = Array.isArray(rawMat) ? rawMat : [rawMat];
        for (const m of mats) {
          if (!m) continue;
          const rec = m as unknown as Record<string, unknown>;
          for (const key of [
            'map',
            'roughnessMap',
            'metalnessMap',
            'bumpMap',
            'normalMap',
            'emissiveMap',
            'aoMap',
            'alphaMap',
          ]) {
            const val = rec[key];
            if (val && typeof val === 'object' && 'isTexture' in val) {
              this.releaseTexture(val as THREE.Texture);
            }
          }
          this.releaseMaterial(m);
        }
      }
    });
  }

  public trackBlobUrl(url: string | null | undefined): void {
    if (url && url.startsWith('blob:')) {
      this.blobUrls.add(url);
    }
  }

  public releaseBlobUrl(url: string | null | undefined): void {
    if (!url || !this.blobUrls.has(url)) return;
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoke error
    }
    this.blobUrls.delete(url);
  }

  public disposeAll(): void {
    for (const entry of this.geometries.values()) {
      entry.resource.dispose();
      this.disposedTotalCount += 1;
    }
    this.geometries.clear();

    for (const entry of this.textures.values()) {
      entry.resource.dispose();
      this.disposedTotalCount += 1;
    }
    this.textures.clear();

    for (const entry of this.materials.values()) {
      entry.resource.dispose();
      this.disposedTotalCount += 1;
    }
    this.materials.clear();

    for (const entry of this.renderTargets.values()) {
      entry.resource.dispose();
      this.disposedTotalCount += 1;
    }
    this.renderTargets.clear();

    for (const url of this.blobUrls) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore
      }
    }
    this.blobUrls.clear();
  }

  public getSnapshot(): GraphicsMemorySnapshot {
    let jsHeapUsedMb: number | null = null;
    let jsHeapLimitMb: number | null = null;
    if (typeof performance !== 'undefined') {
      const perfMem = (
        performance as unknown as {
          memory?: { usedJSHeapSize?: number; jsHeapSizeLimit?: number };
        }
      ).memory;
      if (perfMem && typeof perfMem.usedJSHeapSize === 'number') {
        jsHeapUsedMb = Number((perfMem.usedJSHeapSize / (1024 * 1024)).toFixed(1));
      }
      if (perfMem && typeof perfMem.jsHeapSizeLimit === 'number') {
        jsHeapLimitMb = Number((perfMem.jsHeapSizeLimit / (1024 * 1024)).toFixed(0));
      }
    }

    return {
      trackedGeometries: this.geometries.size,
      trackedMaterials: this.materials.size,
      trackedTextures: this.textures.size,
      trackedRenderTargets: this.renderTargets.size,
      trackedBlobUrls: this.blobUrls.size,
      disposedTotalCount: this.disposedTotalCount,
      jsHeapUsedMb,
      jsHeapLimitMb,
    };
  }
}
