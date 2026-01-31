/**
 * Simple K-Means clustering implementation
 */

export interface Vector {
    id: string;
    vector: number[];
}

export interface ClusterResult {
    paperId: string;
    clusterId: number;
}

export function kMeans(data: Vector[], k: number, maxIterations = 20): ClusterResult[] {
    if (data.length === 0) return [];
    if (data.length <= k) {
        return data.map((d, i) => ({ paperId: d.id, clusterId: i }));
    }

    const dim = data[0].vector.length;
    // Initialize centroids randomly
    const centroids = data
        .sort(() => 0.5 - Math.random())
        .slice(0, k)
        .map(d => [...d.vector]);

    const assignments = new Array(data.length).fill(0);
    let changed = true;
    let iter = 0;

    while (changed && iter < maxIterations) {
        changed = false;
        iter++;

        // Assign points to nearest centroid
        for (let i = 0; i < data.length; i++) {
            let minDist = Infinity;
            let cluster = 0;
            for (let j = 0; j < k; j++) {
                const dist = euclideanDistanceSquared(data[i].vector, centroids[j]);
                if (dist < minDist) {
                    minDist = dist;
                    cluster = j;
                }
            }
            if (assignments[i] !== cluster) {
                assignments[i] = cluster;
                changed = true;
            }
        }

        // Update centroids
        if (changed) {
            const counts = new Array(k).fill(0);
            const newCentroids = Array.from({ length: k }, () => new Array(dim).fill(0));

            for (let i = 0; i < data.length; i++) {
                const cluster = assignments[i];
                counts[cluster]++;
                for (let d = 0; d < dim; d++) {
                    newCentroids[cluster][d] += data[i].vector[d];
                }
            }

            for (let j = 0; j < k; j++) {
                if (counts[j] > 0) {
                    for (let d = 0; d < dim; d++) {
                        centroids[j][d] = newCentroids[j][d] / counts[j];
                    }
                }
            }
        }
    }

    return data.map((d, i) => ({
        paperId: d.id,
        clusterId: assignments[i]
    }));
}

function euclideanDistanceSquared(a: number[], b: number[]): number {
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
        const diff = a[i] - b[i];
        sum += diff * diff;
    }
    return sum;
}
