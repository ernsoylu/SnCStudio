import axios from 'axios';

// In dev, the API is exposed on port 8001 on the same host
// Use relative path '/api' which will be proxied by Nginx to the backend
// Or usage VITE_API_URL if defined
export const API_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
    baseURL: API_URL,
});

export interface Broadcast {
    id: string;
    title: string;
    status: string;
}

export interface JoinResponse {
    token: string;
    ws_url: string;
    role: string;
}

import { logger } from './logger';

export const createBroadcast = async (title: string) => {
    logger.api('api', 'createBroadcast request', { title });
    try {
        const res = await api.post<Broadcast>('/broadcasts/', { title });
        logger.api('api', 'createBroadcast response', { data: res.data });
        return res.data;
    } catch (e) {
        logger.error('api', 'createBroadcast failed', e);
        throw e;
    }
};

export const listBroadcasts = async () => {
    logger.api('api', 'listBroadcasts request');
    try {
        const res = await api.get<Broadcast[]>('/broadcasts/');
        logger.api('api', 'listBroadcasts response', { count: res.data.length });
        return res.data;
    } catch (e) {
        logger.error('api', 'listBroadcasts failed', e);
        throw e;
    }
};

export const createInvite = async (broadcastId: string, role: string) => {
    logger.api('api', 'createInvite request', { broadcastId, role });
    try {
        const res = await api.post(`/broadcasts/${broadcastId}/invites`, null, { params: { role } });
        logger.api('api', 'createInvite response', { data: res.data });
        return res.data;
    } catch (e) {
        logger.error('api', 'createInvite failed', e);
        throw e;
    }
};

export const joinAsHost = async (broadcastId: string, name: string) => {
    logger.api('api', 'joinAsHost request', { broadcastId, name });
    try {
        const res = await api.post<JoinResponse>(`/broadcasts/${broadcastId}/join-as-host`, null, { params: { name } });
        logger.api('api', 'joinAsHost response', { data: res.data });
        return res.data;
    } catch (e) {
        logger.error('api', 'joinAsHost failed', e);
        throw e;
    }
}

export const joinWithToken = async (token: string, name: string) => {
    logger.api('api', 'joinWithToken request', { token, name });
    try {
        const res = await api.post<JoinResponse>(`/join/${token}`, null, { params: { name } });
        logger.api('api', 'joinWithToken response', { data: res.data });
        return res.data;
    } catch (e) {
        logger.error('api', 'joinWithToken failed', e);
        throw e;
    }
}

export default api;
