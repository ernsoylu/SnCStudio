import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { LiveKitRoom, VideoConference, useRoomContext } from '@livekit/components-react';
import '@livekit/components-styles';
import { joinAsHost, createInvite } from '../api';
import { Loader2, Share2 } from 'lucide-react';

export default function StudioRoom() {
    const { id } = useParams<{ id: string }>();
    const [token, setToken] = useState('');
    const [wsUrl, setWsUrl] = useState('');

    useEffect(() => {
        if (!id) return;

        // Auto-join as host for now
        joinAsHost(id, "Host").then(data => {
            setToken(data.token);
            // If API returns localhost but we are on IP, we need to fix it.
            let ws = data.ws_url;
            if (ws.includes("localhost")) {
                ws = ws.replace("localhost", window.location.hostname);
            }
            setWsUrl(ws);
        });
    }, [id]);

    if (!token) {
        return (
            <div className="h-screen flex items-center justify-center bg-slate-950 text-white">
                <Loader2 className="animate-spin w-8 h-8 text-blue-500" />
                <span className="ml-2">Entering Studio...</span>
            </div>
        );
    }

    return (
        <div className="h-screen bg-slate-950 text-white flex flex-col">
            <LiveKitRoom
                video={true}
                audio={true}
                token={token}
                serverUrl={wsUrl}
                data-lk-theme="default"
                style={{ height: '100%' }}
            >
                <StudioHeader broadcastId={id!} />
                <RoomStateDisplay />
                <VideoConference />
            </LiveKitRoom>
        </div>
    );
}

function RoomStateDisplay() {
    const room = useRoomContext();
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const onDisconnected = (reason?: any) => {
            console.log('Disconnected:', reason);
            setError(`Disconnected: ${reason || 'Unknown reason'}`);
        };
        room.on('disconnected', onDisconnected);
        return () => {
            room.off('disconnected', onDisconnected);
        };
    }, [room]);

    if (error) {
        const isIceError = error.includes("pc connection") || error.includes("signal connection");
        return (
            <div className="absolute top-20 left-4 z-50 bg-red-900/90 p-4 rounded text-white max-w-md border border-red-700 shadow-xl">
                <h3 className="font-bold flex items-center gap-2">
                    ❌ Connection Failed
                </h3>
                <p className="mt-2 text-sm">{error}</p>

                {isIceError && (
                    <div className="mt-3 text-xs bg-black/30 p-2 rounded text-red-100">
                        <p className="font-bold mb-1">Potential Cause: Network Blocking</p>
                        <ul className="list-disc pl-4 space-y-1">
                            <li>You are behind a Firewall or VPN blocking UDP.</li>
                            <li>You are using an HTTP Tunnel (like ngrok/pangolin) that naturally drops Video traffic.</li>
                        </ul>
                        <p className="mt-2 font-bold">Fix:</p>
                        <ul className="list-disc pl-4 space-y-1">
                            <li>Use a TURN Server (recommended for production).</li>
                            <li>Test on <b>localhost</b> or same network to verify app health.</li>
                        </ul>
                    </div>
                )}
            </div>
        )
    }

    if (!window.isSecureContext && window.location.hostname !== "localhost") {
        return (
            <div className="absolute top-20 left-4 z-50 bg-yellow-900/80 p-4 rounded text-white max-w-md">
                <h3 className="font-bold flex items-center gap-2">⚠️ Browser Restriction</h3>
                <p className="text-sm mt-1">
                    Browsers block Camera/Mic access on insecure connections (http://{window.location.hostname}).
                </p>
                <p className="text-sm mt-2">
                    <b>Solution:</b><br />
                    1. Use <b>http://localhost:3002</b> if on this machine.<br />
                    2. Or enable "Insecure origins treated as secure" in browser flags.
                </p>
            </div>
        )
    }

    return null;
}

function StudioHeader({ broadcastId }: { broadcastId: string }) {
    const room = useRoomContext();

    const copyInvite = async () => {
        const invite = await createInvite(broadcastId, "guest");
        // Assume app is running on same host, just different port/path
        const url = `${window.location.protocol}//${window.location.host}/join/${invite.token}`;
        if (navigator.clipboard) {
            navigator.clipboard.writeText(url).then(() => {
                alert("Invite link copied to clipboard: " + url);
            }).catch(() => {
                prompt("Copy this invite link:", url);
            });
        } else {
            prompt("Copy this invite link:", url);
        }
    };

    return (
        <div className="absolute top-4 left-4 z-50 flex gap-2">
            <div className="bg-slate-900/80 p-2 rounded text-sm backdrop-blur">
                Status: <span className="font-bold text-green-400">{room.state}</span>
            </div>
            <button onClick={copyInvite} className="bg-blue-600 hover:bg-blue-500 text-white px-3 py-1 rounded text-sm flex items-center gap-2">
                <Share2 size={14} /> Invite Guest
            </button>
        </div>
    )
}
