import { get, type Writable } from "svelte/store"

// Helper for queues
export function dequeue<T>(storeQueue: Writable<T[]>): T | undefined {
    const queue = get(storeQueue)
    if (queue.length === 0) {
        console.error("Game Loop Dequeue Function returned undefined (storeQueue empty)")
        return undefined
    }

    const item = queue[0]
    storeQueue.update(q => q.slice(1))
    return item
}

// Push to queue
export function queue<T>(storeQueue: Writable<T[]>, elements: T[]) {
    storeQueue.update(q => [...q, ...elements])
}

// Put list of elements at the front of a queue (used for priority actions)
export function putListAtFrontOfQueue<T>(storeQueue: Writable<T[]>, elements: T[]) {
    storeQueue.update(q => [...elements, ...q])
}

// Repeated queuing, mainly for movement
export function queueMultiple<T>(storeQueue: Writable<T[]>, elements: T[], repeat: number = 1) {
    for(let i = 0; i < repeat; i++) {
        queue(storeQueue, elements)
    }
}

// Repeated dequeuing, mainly for conditional actions
export function dequeueMultiple<T>(storeQueue: Writable<T[]>, repeat: number = 1): T[] {
    let dequeued: T[] = []
    storeQueue.update(queue => {
        dequeued = queue.slice(0, repeat)
        return queue.slice(repeat)
    })
    return dequeued
}

// Empty queue, mainly for death
export function emptyQueue<T>(storeQueue: Writable<T[]>) {
    storeQueue.set([])
}

// Removes blocks of actions, mainly for conditionals
export function removeSegmentOfQueue<T>(storeQueue: Writable<T[]>, startIndex: number, total: number) {
    storeQueue.update(queue => [
        ...queue.slice(0, startIndex),
        ...queue.slice(startIndex + total)
    ])
}