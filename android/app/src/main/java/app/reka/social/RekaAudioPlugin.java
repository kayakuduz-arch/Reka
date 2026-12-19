package app.reka.social;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.speech.RecognitionListener;
import android.speech.RecognitionSupport;
import android.speech.RecognitionSupportCallback;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Base64;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(
    name = "RekaAudio",
    permissions = {
        @Permission(
            alias = "bluetooth",
            strings = { Manifest.permission.BLUETOOTH_CONNECT }
        ),
        @Permission(
            alias = "microphone",
            strings = { Manifest.permission.RECORD_AUDIO }
        )
    }
)
public class RekaAudioPlugin extends Plugin {

    private MediaRecorder voiceRecorder = null;
    private File voiceOutputFile = null;
    private long voiceStartedAtMs = 0L;
    private long voiceAccumulatedMs = 0L;
    private boolean voicePaused = false;
    private final ExecutorService transcribeExecutor = Executors.newSingleThreadExecutor();

    private AudioManager getAudioManager() {
        return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
    }

    private boolean hasBluetoothConnectPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        return ContextCompat.checkSelfPermission(
            getContext(), Manifest.permission.BLUETOOTH_CONNECT
        ) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean hasMicPermission() {
        return ContextCompat.checkSelfPermission(
            getContext(), Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean hasConnectedBluetoothSco(AudioManager am) {
        if (am == null) return false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                List<AudioDeviceInfo> list = am.getAvailableCommunicationDevices();
                for (AudioDeviceInfo dev : list) {
                    int t = dev.getType();
                    if (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                        t == AudioDeviceInfo.TYPE_BLE_HEADSET) {
                        return true;
                    }
                }
                return false;
            }
            AudioDeviceInfo[] outputs = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
            for (AudioDeviceInfo dev : outputs) {
                int t = dev.getType();
                if (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) {
                    return true;
                }
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    @PluginMethod
    public void requestBluetoothPermission(PluginCall call) {
        if (hasBluetoothConnectPermission()) {
            JSObject out = new JSObject();
            out.put("granted", true);
            call.resolve(out);
            return;
        }
        requestPermissionForAlias("bluetooth", call, "onBtPermResult");
    }

    @PermissionCallback
    private void onBtPermResult(PluginCall call) {
        JSObject out = new JSObject();
        out.put("granted", hasBluetoothConnectPermission());
        call.resolve(out);
    }

    @PluginMethod
    public void getAudioDevices(PluginCall call) {
        AudioManager am = getAudioManager();
        JSArray devices = new JSArray();
        boolean hasBluetooth = false;
        boolean hasWired = false;
        String activeRoute = "speaker";

        if (am != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                List<AudioDeviceInfo> list = am.getAvailableCommunicationDevices();
                for (AudioDeviceInfo dev : list) {
                    int type = dev.getType();
                    if (type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                        type == AudioDeviceInfo.TYPE_BLE_HEADSET) {
                        hasBluetooth = true;
                        JSObject o = new JSObject();
                        o.put("route", "bluetooth");
                        o.put("label", "Bluetooth (" + dev.getProductName() + ")");
                        devices.put(o);
                    } else if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                        type == AudioDeviceInfo.TYPE_USB_HEADSET) {
                        hasWired = true;
                        JSObject o = new JSObject();
                        o.put("route", "wired");
                        o.put("label", "Kablolu Kulaklık");
                        devices.put(o);
                    }
                }
                AudioDeviceInfo curr = am.getCommunicationDevice();
                if (curr != null) {
                    int t = curr.getType();
                    if (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == AudioDeviceInfo.TYPE_BLE_HEADSET) {
                        activeRoute = "bluetooth";
                    } else if (t == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) {
                        activeRoute = "earpiece";
                    } else {
                        activeRoute = "speaker";
                    }
                }
            } else {
                AudioDeviceInfo[] outputs = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
                for (AudioDeviceInfo dev : outputs) {
                    int type = dev.getType();
                    if (type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) {
                        hasBluetooth = true;
                        JSObject o = new JSObject();
                        o.put("route", "bluetooth");
                        o.put("label", "Bluetooth Kulaklık");
                        devices.put(o);
                    } else if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET) {
                        hasWired = true;
                        JSObject o = new JSObject();
                        o.put("route", "wired");
                        o.put("label", "Kablolu Kulaklık");
                        devices.put(o);
                    }
                }
                if (am.isBluetoothScoOn()) activeRoute = "bluetooth";
                else if (am.isSpeakerphoneOn()) activeRoute = "speaker";
                else activeRoute = "earpiece";
            }
        }

        JSObject out = new JSObject();
        out.put("hasBluetooth", hasBluetooth);
        out.put("hasWired", hasWired);
        out.put("activeRoute", activeRoute);
        out.put("devices", devices);
        call.resolve(out);
    }

    @PluginMethod
    public void setAudioRoute(PluginCall call) {
        final String route = call.getString("route", "auto");
        final boolean inCall = call.getBoolean("inCall", true);
        AudioManager am = getAudioManager();
        if (am == null) {
            JSObject out = new JSObject();
            out.put("applied", "speaker");
            call.resolve(out);
            return;
        }

        String applied = route;
        try {
            // Sistem mikrofonunun kilitli/sessiz kalmasını mutlaka engelle
            am.setMicrophoneMute(false);

            boolean btConnected = hasConnectedBluetoothSco(am);

            // Arama DIŞI ses/video kaydında Bluetooth özellikle istenip bağlı değilse
            // iletişim yönlendirmesini zorlama — aksi halde bazı cihazlarda mikrofon susar!
            if (!inCall && (!"bluetooth".equals(route) || !btConnected)) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    try { am.clearCommunicationDevice(); } catch (Exception ignored) {}
                } else {
                    try { am.stopBluetoothSco(); } catch (Exception ignored) {}
                    am.setBluetoothScoOn(false);
                    am.setSpeakerphoneOn(false);
                }
                am.setMode(AudioManager.MODE_NORMAL);
                JSObject out = new JSObject();
                out.put("applied", "auto");
                call.resolve(out);
                return;
            }

            am.setMode(inCall ? AudioManager.MODE_IN_COMMUNICATION : AudioManager.MODE_NORMAL);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                List<AudioDeviceInfo> list = am.getAvailableCommunicationDevices();
                AudioDeviceInfo target = null;

                if (("bluetooth".equals(route) || "auto".equals(route)) && btConnected) {
                    for (AudioDeviceInfo dev : list) {
                        int t = dev.getType();
                        if (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                            t == AudioDeviceInfo.TYPE_BLE_HEADSET) {
                            target = dev;
                            applied = "bluetooth";
                            break;
                        }
                    }
                }
                if (target == null && "auto".equals(route)) {
                    for (AudioDeviceInfo dev : list) {
                        int t = dev.getType();
                        if (t == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                            t == AudioDeviceInfo.TYPE_USB_HEADSET) {
                            target = dev;
                            applied = "wired";
                            break;
                        }
                    }
                }
                if (target == null && "earpiece".equals(route)) {
                    for (AudioDeviceInfo dev : list) {
                        if (dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) {
                            target = dev;
                            applied = "earpiece";
                            break;
                        }
                    }
                }
                if (target == null) {
                    for (AudioDeviceInfo dev : list) {
                        if (dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                            target = dev;
                            applied = "speaker";
                            break;
                        }
                    }
                }
                if (target != null) {
                    am.setCommunicationDevice(target);
                }
            } else {
                // API <= 30: SADECE gerçek bir Bluetooth SCO cihazı bağlıysa SCO aç!
                if (("bluetooth".equals(route) || "auto".equals(route)) && btConnected) {
                    try {
                        am.startBluetoothSco();
                        am.setBluetoothScoOn(true);
                        am.setSpeakerphoneOn(false);
                        applied = "bluetooth";
                    } catch (Exception ignored) {
                        am.setBluetoothScoOn(false);
                        am.setSpeakerphoneOn(!"earpiece".equals(route));
                        applied = "earpiece".equals(route) ? "earpiece" : "speaker";
                    }
                } else if ("earpiece".equals(route)) {
                    try { am.stopBluetoothSco(); } catch (Exception ignored) {}
                    am.setBluetoothScoOn(false);
                    am.setSpeakerphoneOn(false);
                    applied = "earpiece";
                } else {
                    try { am.stopBluetoothSco(); } catch (Exception ignored) {}
                    am.setBluetoothScoOn(false);
                    am.setSpeakerphoneOn(true);
                    applied = "speaker";
                }
            }
        } catch (Exception ignored) {
        }

        JSObject out = new JSObject();
        out.put("applied", applied);
        call.resolve(out);
    }

    @PluginMethod
    public void startCallForegroundService(PluginCall call) {
        String peerName = call.getString("peerName", "Reka Araması");
        String callType = call.getString("callType", "audio");
        if (!hasMicPermission()) {
            JSObject out = new JSObject();
            out.put("started", false);
            call.resolve(out);
            return;
        }
        try {
            Intent svc = new Intent(getContext(), RekaCallService.class);
            svc.putExtra(RekaCallService.EXTRA_PEER_NAME, peerName);
            svc.putExtra(RekaCallService.EXTRA_CALL_TYPE, callType);
            ContextCompat.startForegroundService(getContext(), svc);
            MainActivity.setActiveCallRunning(true);
            JSObject out = new JSObject();
            out.put("started", true);
            call.resolve(out);
        } catch (Exception ex) {
            JSObject out = new JSObject();
            out.put("started", false);
            call.resolve(out);
        }
    }

    @PluginMethod
    public void stopCallForegroundService(PluginCall call) {
        MainActivity.setActiveCallRunning(false);
        try {
            getContext().stopService(new Intent(getContext(), RekaCallService.class));
        } catch (Exception ignored) {
        }
        JSObject out = new JSObject();
        out.put("stopped", true);
        call.resolve(out);
    }

    @PluginMethod
    public void resetAudioMode(PluginCall call) {
        AudioManager am = getAudioManager();
        if (am != null) {
            try {
                am.setMicrophoneMute(false);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    am.clearCommunicationDevice();
                } else {
                    try { am.stopBluetoothSco(); } catch (Exception ignored) {}
                    am.setBluetoothScoOn(false);
                    am.setSpeakerphoneOn(false);
                }
                am.setMode(AudioManager.MODE_NORMAL);
            } catch (Exception ignored) {
            }
        }
        JSObject out = new JSObject();
        out.put("reset", true);
        call.resolve(out);
    }

    // =========================================================================
    // YEREL ANDROID SESLİ MESAJ KAYDEDİCİ (MediaRecorder -> AAC .m4a)
    // WebView MediaRecorder'ın sessiz kaldığı tüm Android cihazlarda %100 çalışır
    // =========================================================================
    private synchronized void releaseVoiceRecorder(boolean deleteFile) {
        if (voiceRecorder != null) {
            try {
                voiceRecorder.stop();
            } catch (Exception ignored) {
            }
            try {
                voiceRecorder.reset();
            } catch (Exception ignored) {
            }
            try {
                voiceRecorder.release();
            } catch (Exception ignored) {
            }
            voiceRecorder = null;
        }
        voicePaused = false;
        if (deleteFile && voiceOutputFile != null) {
            try {
                if (voiceOutputFile.exists()) voiceOutputFile.delete();
            } catch (Exception ignored) {
            }
            voiceOutputFile = null;
        }
    }

    @PluginMethod
    public void startNativeVoiceRecord(PluginCall call) {
        if (!hasMicPermission()) {
            requestPermissionForAlias("microphone", call, "onMicPermForVoice");
            return;
        }
        startNativeVoiceRecordInternal(call);
    }

    @PermissionCallback
    private void onMicPermForVoice(PluginCall call) {
        if (!hasMicPermission()) {
            call.reject("Mikrofon izni verilmedi. Uygulama ayarlarından mikrofon iznini aç.");
            return;
        }
        startNativeVoiceRecordInternal(call);
    }

    private synchronized void startNativeVoiceRecordInternal(PluginCall call) {
        releaseVoiceRecorder(true);

        AudioManager am = getAudioManager();
        if (am != null) {
            try {
                am.setMicrophoneMute(false);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    am.clearCommunicationDevice();
                } else {
                    try { am.stopBluetoothSco(); } catch (Exception ignored) {}
                    am.setBluetoothScoOn(false);
                    am.setSpeakerphoneOn(false);
                }
                am.setMode(AudioManager.MODE_NORMAL);
            } catch (Exception ignored) {
            }
        }

        int[] sources = new int[] {
            MediaRecorder.AudioSource.MIC,
            MediaRecorder.AudioSource.VOICE_RECOGNITION,
            MediaRecorder.AudioSource.DEFAULT
        };

        Exception lastErr = null;
        for (int src : sources) {
            File outFile = new File(
                getContext().getCacheDir(),
                "reka_voice_" + System.currentTimeMillis() + ".m4a"
            );
            MediaRecorder rec = null;
            try {
                rec = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                    ? new MediaRecorder(getContext())
                    : new MediaRecorder();
                rec.setAudioSource(src);
                rec.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
                rec.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
                rec.setAudioSamplingRate(44100);
                rec.setAudioEncodingBitRate(96000);
                rec.setAudioChannels(1);
                rec.setOutputFile(outFile.getAbsolutePath());
                rec.prepare();
                rec.start();

                voiceRecorder = rec;
                voiceOutputFile = outFile;
                voiceStartedAtMs = System.currentTimeMillis();
                voiceAccumulatedMs = 0L;
                voicePaused = false;

                JSObject out = new JSObject();
                out.put("started", true);
                call.resolve(out);
                return;
            } catch (Exception ex) {
                lastErr = ex;
                if (rec != null) {
                    try { rec.reset(); } catch (Exception ignored) {}
                    try { rec.release(); } catch (Exception ignored) {}
                }
                if (outFile.exists()) {
                    try { outFile.delete(); } catch (Exception ignored) {}
                }
            }
        }

        call.reject(
            "Mikrofon başlatılamadı" + (lastErr != null && lastErr.getMessage() != null
                ? ": " + lastErr.getMessage()
                : ".")
        );
    }

    @PluginMethod
    public synchronized void pauseNativeVoiceRecord(PluginCall call) {
        if (voiceRecorder != null && !voicePaused && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            try {
                voiceRecorder.pause();
                voiceAccumulatedMs += Math.max(0L, System.currentTimeMillis() - voiceStartedAtMs);
                voicePaused = true;
                JSObject out = new JSObject();
                out.put("paused", true);
                call.resolve(out);
                return;
            } catch (Exception ignored) {
            }
        }
        JSObject out = new JSObject();
        out.put("paused", false);
        call.resolve(out);
    }

    @PluginMethod
    public synchronized void resumeNativeVoiceRecord(PluginCall call) {
        if (voiceRecorder != null && voicePaused && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            try {
                voiceRecorder.resume();
                voiceStartedAtMs = System.currentTimeMillis();
                voicePaused = false;
                JSObject out = new JSObject();
                out.put("resumed", true);
                call.resolve(out);
                return;
            } catch (Exception ignored) {
            }
        }
        JSObject out = new JSObject();
        out.put("resumed", false);
        call.resolve(out);
    }

    @PluginMethod
    public synchronized void getVoiceAmplitude(PluginCall call) {
        int level = 10;
        if (voiceRecorder != null && !voicePaused) {
            try {
                int maxAmp = voiceRecorder.getMaxAmplitude(); // 0..32767
                if (maxAmp > 0) {
                    double norm = Math.min(1.0, Math.pow(maxAmp / 22000.0, 0.55));
                    level = Math.min(100, Math.max(8, (int) Math.round(norm * 100.0)));
                }
            } catch (Exception ignored) {
            }
        }
        JSObject out = new JSObject();
        out.put("amplitude", level);
        call.resolve(out);
    }

    @PluginMethod
    public synchronized void stopNativeVoiceRecord(PluginCall call) {
        if (voiceRecorder == null || voiceOutputFile == null) {
            call.reject("Aktif ses kaydı bulunamadı.");
            return;
        }

        long totalMs = voiceAccumulatedMs;
        if (!voicePaused && voiceStartedAtMs > 0L) {
            totalMs += Math.max(0L, System.currentTimeMillis() - voiceStartedAtMs);
        }

        File fileToRead = voiceOutputFile;
        try {
            voiceRecorder.stop();
        } catch (Exception ignored) {
        }
        try {
            voiceRecorder.reset();
        } catch (Exception ignored) {
        }
        try {
            voiceRecorder.release();
        } catch (Exception ignored) {
        }
        voiceRecorder = null;
        voiceOutputFile = null;
        voicePaused = false;

        try {
            if (!fileToRead.exists() || fileToRead.length() <= 0L) {
                call.reject("Ses kaydı boş oluştu.");
                return;
            }
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            try (FileInputStream fis = new FileInputStream(fileToRead)) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = fis.read(buf)) > 0) {
                    baos.write(buf, 0, n);
                }
            }
            String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
            JSObject out = new JSObject();
            out.put("dataUrl", "data:audio/mp4;base64," + b64);
            out.put("mimeType", "audio/mp4");
            out.put("ext", "m4a");
            out.put("durationMs", Math.max(400L, totalMs));
            call.resolve(out);
        } catch (Exception ex) {
            call.reject("Ses kaydı okunamadı: " + ex.getMessage());
        } finally {
            try {
                if (fileToRead.exists()) fileToRead.delete();
            } catch (Exception ignored) {
            }
        }
    }

    @PluginMethod
    public synchronized void cancelNativeVoiceRecord(PluginCall call) {
        releaseVoiceRecorder(true);
        JSObject out = new JSObject();
        out.put("cancelled", true);
        call.resolve(out);
    }

    // =========================================================================
    // YEREL ANDROID SES DOSYASI TRANSKRİPTİ (Android 13+ MediaCodec -> SpeechRecognizer)
    // =========================================================================
    private byte[] decodeAudioFileToPcm16kMono(File audioFile) throws Exception {
        MediaExtractor extractor = new MediaExtractor();
        MediaCodec codec = null;
        try {
            extractor.setDataSource(audioFile.getAbsolutePath());
            int audioTrackIdx = -1;
            MediaFormat inputFormat = null;
            for (int i = 0; i < extractor.getTrackCount(); i++) {
                MediaFormat fmt = extractor.getTrackFormat(i);
                String mime = fmt.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.startsWith("audio/")) {
                    audioTrackIdx = i;
                    inputFormat = fmt;
                    break;
                }
            }
            if (audioTrackIdx < 0 || inputFormat == null) {
                return new byte[0];
            }

            extractor.selectTrack(audioTrackIdx);
            String mime = inputFormat.getString(MediaFormat.KEY_MIME);
            int srcSampleRate = inputFormat.containsKey(MediaFormat.KEY_SAMPLE_RATE)
                ? inputFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                : 44100;
            int srcChannels = inputFormat.containsKey(MediaFormat.KEY_CHANNEL_COUNT)
                ? inputFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                : 1;

            codec = MediaCodec.createDecoderByType(mime);
            codec.configure(inputFormat, null, null, 0);
            codec.start();

            ByteArrayOutputStream rawMonoOut = new ByteArrayOutputStream();
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            boolean sawInputEos = false;
            boolean sawOutputEos = false;
            int maxMonoSamples = Math.max(16000, srcSampleRate * 120); // max 120s

            while (!sawOutputEos && rawMonoOut.size() / 2 < maxMonoSamples) {
                if (!sawInputEos) {
                    int inIdx = codec.dequeueInputBuffer(10_000);
                    if (inIdx >= 0) {
                        ByteBuffer inBuf = codec.getInputBuffer(inIdx);
                        if (inBuf != null) {
                            int sampleSize = extractor.readSampleData(inBuf, 0);
                            if (sampleSize < 0) {
                                codec.queueInputBuffer(
                                    inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM
                                );
                                sawInputEos = true;
                            } else {
                                long pts = extractor.getSampleTime();
                                codec.queueInputBuffer(inIdx, 0, sampleSize, pts, 0);
                                extractor.advance();
                            }
                        }
                    }
                }

                int outIdx = codec.dequeueOutputBuffer(info, 10_000);
                if (outIdx >= 0) {
                    ByteBuffer outBuf = codec.getOutputBuffer(outIdx);
                    if (outBuf != null && info.size > 0) {
                        outBuf.position(info.offset);
                        outBuf.limit(info.offset + info.size);
                        byte[] chunk = new byte[info.size];
                        outBuf.get(chunk);

                        int frameBytes = 2 * Math.max(1, srcChannels);
                        int frames = chunk.length / frameBytes;
                        for (int f = 0; f < frames; f++) {
                            int sum = 0;
                            for (int ch = 0; ch < srcChannels; ch++) {
                                int off = f * frameBytes + ch * 2;
                                short sample = (short) ((chunk[off] & 0xFF) | (chunk[off + 1] << 8));
                                sum += sample;
                            }
                            short mono = (short) (sum / Math.max(1, srcChannels));
                            rawMonoOut.write(mono & 0xFF);
                            rawMonoOut.write((mono >> 8) & 0xFF);
                        }
                    }
                    codec.releaseOutputBuffer(outIdx, false);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                        sawOutputEos = true;
                    }
                } else if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    MediaFormat outFmt = codec.getOutputFormat();
                    if (outFmt.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
                        srcSampleRate = outFmt.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                    }
                    if (outFmt.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
                        srcChannels = outFmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                    }
                }
            }

            byte[] srcBytes = rawMonoOut.toByteArray();
            if (srcBytes.length < 4) return new byte[0];
            if (srcSampleRate == 16000) return srcBytes;

            int srcSamples = srcBytes.length / 2;
            short[] srcPcm = new short[srcSamples];
            ByteBuffer.wrap(srcBytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(srcPcm);

            int dstSamples = Math.max(1, (int) Math.round((double) srcSamples * 16000.0 / (double) srcSampleRate));
            byte[] dstBytes = new byte[dstSamples * 2];
            double ratio = (double) srcSampleRate / 16000.0;
            for (int i = 0; i < dstSamples; i++) {
                double pos = i * ratio;
                int idx0 = Math.min(srcSamples - 1, (int) pos);
                int idx1 = Math.min(srcSamples - 1, idx0 + 1);
                double frac = pos - idx0;
                short s = (short) Math.round(srcPcm[idx0] * (1.0 - frac) + srcPcm[idx1] * frac);
                dstBytes[i * 2] = (byte) (s & 0xFF);
                dstBytes[i * 2 + 1] = (byte) ((s >> 8) & 0xFF);
            }
            return dstBytes;
        } finally {
            if (codec != null) {
                try { codec.stop(); } catch (Exception ignored) {}
                try { codec.release(); } catch (Exception ignored) {}
            }
            try { extractor.release(); } catch (Exception ignored) {}
        }
    }

    @PluginMethod
    public void transcribeAudioFile(PluginCall call) {
        final String audioUrl = call.getString("url", "");
        final String locale = call.getString("locale", "tr-TR");

        if (audioUrl == null || audioUrl.trim().isEmpty()) {
            JSObject out = new JSObject();
            out.put("supported", false);
            out.put("transcript", JSObject.NULL);
            out.put("reason", "empty_url");
            call.resolve(out);
            return;
        }

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject out = new JSObject();
            out.put("supported", false);
            out.put("transcript", JSObject.NULL);
            out.put("reason", "api_below_33");
            call.resolve(out);
            return;
        }

        if (!SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext())) {
            JSObject out = new JSObject();
            out.put("supported", false);
            out.put("transcript", JSObject.NULL);
            out.put("reason", "on_device_unavailable");
            call.resolve(out);
            return;
        }

        final Handler mainHandler = new Handler(Looper.getMainLooper());
        final String langPrefix = locale.contains("-")
            ? locale.substring(0, locale.indexOf('-')).toLowerCase()
            : locale.toLowerCase();

        // Önce cihaz içi dil paketinin kurulu olup olmadığını ~20ms içinde doğrula;
        // kurulu değilse 45sn beklemeden hemen hafif Whisper motoruna düş!
        mainHandler.post(() -> {
            final SpeechRecognizer probe;
            try {
                probe = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
            } catch (Exception ex) {
                JSObject out = new JSObject();
                out.put("supported", false);
                out.put("transcript", JSObject.NULL);
                out.put("reason", "probe_create_failed");
                call.resolve(out);
                return;
            }

            final AtomicBoolean probeDone = new AtomicBoolean(false);
            final Runnable probeTimeout = () -> {
                if (probeDone.compareAndSet(false, true)) {
                    try { probe.destroy(); } catch (Exception ignored) {}
                    JSObject out = new JSObject();
                    out.put("supported", false);
                    out.put("transcript", JSObject.NULL);
                    out.put("reason", "probe_timeout");
                    call.resolve(out);
                }
            };
            mainHandler.postDelayed(probeTimeout, 2500L);

            Intent checkIntent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            checkIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale);

            try {
                probe.checkRecognitionSupport(checkIntent, transcribeExecutor, new RecognitionSupportCallback() {
                    @Override
                    public void onSupportResult(RecognitionSupport recognitionSupport) {
                        if (!probeDone.compareAndSet(false, true)) return;
                        mainHandler.removeCallbacks(probeTimeout);
                        mainHandler.post(() -> {
                            try { probe.destroy(); } catch (Exception ignored) {}
                        });

                        boolean installed = false;
                        List<String> installedLangs = recognitionSupport.getInstalledOnDeviceLanguages();
                        if (installedLangs != null) {
                            for (String lang : installedLangs) {
                                if (lang != null && (lang.equalsIgnoreCase(locale) || lang.toLowerCase().startsWith(langPrefix))) {
                                    installed = true;
                                    break;
                                }
                            }
                        }

                        if (!installed) {
                            JSObject out = new JSObject();
                            out.put("supported", false);
                            out.put("transcript", JSObject.NULL);
                            out.put("reason", "on_device_lang_not_installed");
                            call.resolve(out);
                            return;
                        }

                        runOnDeviceFileTranscription(call, audioUrl, locale, mainHandler);
                    }

                    @Override
                    public void onError(int error) {
                        if (!probeDone.compareAndSet(false, true)) return;
                        mainHandler.removeCallbacks(probeTimeout);
                        mainHandler.post(() -> {
                            try { probe.destroy(); } catch (Exception ignored) {}
                        });
                        JSObject out = new JSObject();
                        out.put("supported", false);
                        out.put("transcript", JSObject.NULL);
                        out.put("reason", "probe_err_" + error);
                        call.resolve(out);
                    }
                });
            } catch (Exception ex) {
                if (probeDone.compareAndSet(false, true)) {
                    mainHandler.removeCallbacks(probeTimeout);
                    try { probe.destroy(); } catch (Exception ignored) {}
                    JSObject out = new JSObject();
                    out.put("supported", false);
                    out.put("transcript", JSObject.NULL);
                    out.put("reason", "probe_exception");
                    call.resolve(out);
                }
            }
        });
    }

    private void runOnDeviceFileTranscription(
        PluginCall call,
        String audioUrl,
        String locale,
        Handler mainHandler
    ) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject out = new JSObject();
            out.put("supported", false);
            out.put("transcript", JSObject.NULL);
            call.resolve(out);
            return;
        }

        transcribeExecutor.execute(() -> {
            File tmpAudio = new File(
                getContext().getCacheDir(),
                "reka_stt_" + System.currentTimeMillis() + ".audio"
            );
            File tmpPcm = new File(
                getContext().getCacheDir(),
                "reka_stt_" + System.currentTimeMillis() + ".pcm"
            );
            try {
                // 1) Ses dosyasını indir
                HttpURLConnection conn = (HttpURLConnection) new URL(audioUrl).openConnection();
                conn.setConnectTimeout(10_000);
                conn.setReadTimeout(15_000);
                conn.setRequestMethod("GET");
                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) {
                    JSObject out = new JSObject();
                    out.put("supported", true);
                    out.put("transcript", JSObject.NULL);
                    out.put("reason", "http_" + code);
                    call.resolve(out);
                    return;
                }
                try (InputStream is = conn.getInputStream();
                     FileOutputStream fos = new FileOutputStream(tmpAudio)) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = is.read(buf)) > 0) {
                        fos.write(buf, 0, n);
                    }
                } finally {
                    conn.disconnect();
                }

                // 2) 16kHz 16-bit mono PCM dosyasına çöz
                final byte[] pcm16k = decodeAudioFileToPcm16kMono(tmpAudio);
                try { if (tmpAudio.exists()) tmpAudio.delete(); } catch (Exception ignored) {}
                if (pcm16k.length < 640) {
                    JSObject out = new JSObject();
                    out.put("supported", true);
                    out.put("transcript", JSObject.NULL);
                    out.put("reason", "empty_pcm");
                    call.resolve(out);
                    return;
                }

                try (FileOutputStream pcmOut = new FileOutputStream(tmpPcm)) {
                    pcmOut.write(pcm16k);
                }

                final ParcelFileDescriptor audioPfd = ParcelFileDescriptor.open(
                    tmpPcm,
                    ParcelFileDescriptor.MODE_READ_ONLY
                );
                final AtomicBoolean resolved = new AtomicBoolean(false);
                final long audioDurationMs = Math.max(1000L, (pcm16k.length * 1000L) / 32000L);

                mainHandler.post(() -> {
                    final SpeechRecognizer recognizer;
                    try {
                        recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
                    } catch (Exception ex) {
                        try { audioPfd.close(); } catch (Exception ignored) {}
                        try { if (tmpPcm.exists()) tmpPcm.delete(); } catch (Exception ignored) {}
                        if (resolved.compareAndSet(false, true)) {
                            JSObject out = new JSObject();
                            out.put("supported", false);
                            out.put("transcript", JSObject.NULL);
                            out.put("reason", "create_failed");
                            call.resolve(out);
                        }
                        return;
                    }

                    final StringBuilder partialBuf = new StringBuilder();
                    final Runnable[] timeoutRef = new Runnable[1];

                    final java.util.function.BiConsumer<String, String> finish = (text, reason) -> {
                        if (!resolved.compareAndSet(false, true)) return;
                        if (timeoutRef[0] != null) mainHandler.removeCallbacks(timeoutRef[0]);
                        try { recognizer.cancel(); } catch (Exception ignored) {}
                        try { recognizer.destroy(); } catch (Exception ignored) {}
                        try { audioPfd.close(); } catch (Exception ignored) {}
                        try { if (tmpPcm.exists()) tmpPcm.delete(); } catch (Exception ignored) {}
                        JSObject out = new JSObject();
                        out.put("supported", true);
                        if (text != null && !text.trim().isEmpty()) {
                            out.put("transcript", text.trim());
                        } else {
                            out.put("transcript", JSObject.NULL);
                            if (reason != null) out.put("reason", reason);
                        }
                        call.resolve(out);
                    };

                    timeoutRef[0] = () -> {
                        String fallback = partialBuf.toString().trim();
                        finish.accept(fallback.isEmpty() ? null : fallback, "timeout");
                    };
                    mainHandler.postDelayed(timeoutRef[0], Math.min(20_000L, audioDurationMs + 8_000L));

                    recognizer.setRecognitionListener(new RecognitionListener() {
                        @Override public void onReadyForSpeech(Bundle params) {}
                        @Override public void onBeginningOfSpeech() {}
                        @Override public void onRmsChanged(float rmsdB) {}
                        @Override public void onBufferReceived(byte[] buffer) {}
                        @Override public void onEndOfSpeech() {}
                        @Override public void onEvent(int eventType, Bundle params) {}

                        @Override
                        public void onPartialResults(Bundle partialResults) {
                            if (partialResults == null) return;
                            ArrayList<String> list = partialResults.getStringArrayList(
                                SpeechRecognizer.RESULTS_RECOGNITION
                            );
                            if (list != null && !list.isEmpty() && list.get(0) != null) {
                                String s = list.get(0).trim();
                                if (!s.isEmpty()) {
                                    partialBuf.setLength(0);
                                    partialBuf.append(s);
                                }
                            }
                        }

                        @Override
                        public void onResults(Bundle results) {
                            String finalText = null;
                            if (results != null) {
                                ArrayList<String> list = results.getStringArrayList(
                                    SpeechRecognizer.RESULTS_RECOGNITION
                                );
                                if (list != null && !list.isEmpty()) {
                                    finalText = list.get(0);
                                }
                            }
                            if (finalText == null || finalText.trim().isEmpty()) {
                                finalText = partialBuf.toString().trim();
                            }
                            finish.accept(finalText, "ok");
                        }

                        @Override
                        public void onError(int error) {
                            String fallback = partialBuf.toString().trim();
                            finish.accept(fallback.isEmpty() ? null : fallback, "err_" + error);
                        }
                    });

                    Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    intent.putExtra(
                        RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                        RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
                    );
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale);
                    intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                    intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                    intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, audioPfd);
                    intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1);
                    intent.putExtra(
                        RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING,
                        AudioFormat.ENCODING_PCM_16BIT
                    );
                    intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, 16000);

                    try {
                        recognizer.startListening(intent);
                    } catch (Exception ex) {
                        finish.accept(null, "start_failed");
                    }
                });
            } catch (Exception ex) {
                try { if (tmpAudio.exists()) tmpAudio.delete(); } catch (Exception ignored) {}
                try { if (tmpPcm.exists()) tmpPcm.delete(); } catch (Exception ignored) {}
                JSObject out = new JSObject();
                out.put("supported", true);
                out.put("transcript", JSObject.NULL);
                out.put("reason", ex.getMessage() != null ? ex.getMessage() : "exception");
                call.resolve(out);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        releaseVoiceRecorder(true);
        transcribeExecutor.shutdownNow();
        super.handleOnDestroy();
    }
}
