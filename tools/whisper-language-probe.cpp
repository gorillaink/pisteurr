#include "whisper.h"

#include <algorithm>
#include <cstdint>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <iterator>
#include <string>
#include <vector>

namespace {

uint16_t read_u16(const std::vector<uint8_t>& bytes, size_t offset) {
    return static_cast<uint16_t>(bytes[offset]) |
           static_cast<uint16_t>(bytes[offset + 1] << 8);
}

uint32_t read_u32(const std::vector<uint8_t>& bytes, size_t offset) {
    return static_cast<uint32_t>(bytes[offset]) |
           (static_cast<uint32_t>(bytes[offset + 1]) << 8) |
           (static_cast<uint32_t>(bytes[offset + 2]) << 16) |
           (static_cast<uint32_t>(bytes[offset + 3]) << 24);
}

bool read_wav(const char* path, std::vector<float>& pcm) {
    std::ifstream input(path, std::ios::binary);
    if (!input) return false;
    std::vector<uint8_t> bytes((std::istreambuf_iterator<char>(input)), {});
    if (bytes.size() < 44 || bytes.size() > 2 * 1024 * 1024 ||
        std::string(bytes.begin(), bytes.begin() + 4) != "RIFF" ||
        std::string(bytes.begin() + 8, bytes.begin() + 12) != "WAVE") {
        return false;
    }

    uint16_t format = 0;
    uint16_t channels = 0;
    uint16_t bits = 0;
    uint32_t sample_rate = 0;
    size_t data_offset = 0;
    size_t data_size = 0;
    for (size_t offset = 12; offset + 8 <= bytes.size();) {
        uint32_t chunk_size = read_u32(bytes, offset + 4);
        const size_t content = offset + 8;
        const bool data_chunk = std::string(bytes.begin() + offset, bytes.begin() + offset + 4) == "data";
        // FFmpeg uses an unknown-size sentinel for WAV written to a pipe.
        if (data_chunk && chunk_size == UINT32_MAX) {
            chunk_size = static_cast<uint32_t>(bytes.size() - content);
        }
        if (chunk_size > bytes.size() - content) return false;
        if (std::string(bytes.begin() + offset, bytes.begin() + offset + 4) == "fmt ") {
            if (chunk_size < 16) return false;
            format = read_u16(bytes, content);
            channels = read_u16(bytes, content + 2);
            sample_rate = read_u32(bytes, content + 4);
            bits = read_u16(bytes, content + 14);
        } else if (data_chunk) {
            data_offset = content;
            data_size = chunk_size;
        }
        offset = content + chunk_size + (chunk_size & 1U);
    }
    if (format != 1 || channels != 1 || sample_rate != 16000 || bits != 16 ||
        data_size < 2 || data_size % 2 != 0 || data_offset + data_size > bytes.size()) {
        return false;
    }

    pcm.resize(data_size / 2);
    for (size_t i = 0; i < pcm.size(); ++i) {
        const int16_t sample = static_cast<int16_t>(read_u16(bytes, data_offset + i * 2));
        pcm[i] = static_cast<float>(sample) / 32768.0f;
    }
    return true;
}

std::string escape_json(const char* value) {
    std::string escaped;
    for (const unsigned char character : std::string(value)) {
        switch (character) {
            case '"': escaped += "\\\""; break;
            case '\\': escaped += "\\\\"; break;
            case '\b': escaped += "\\b"; break;
            case '\f': escaped += "\\f"; break;
            case '\n': escaped += "\\n"; break;
            case '\r': escaped += "\\r"; break;
            case '\t': escaped += "\\t"; break;
            default:
                if (character < 0x20) return {};
                escaped += static_cast<char>(character);
        }
    }
    return escaped;
}

}  // namespace

int main(int argc, char** argv) {
    if (argc != 3) { std::cerr << "usage error\n"; return 2; }

    std::vector<float> pcm;
    if (!read_wav(argv[2], pcm)) { std::cerr << "unsupported or invalid WAV\n"; return 3; }

    whisper_context_params context_params = whisper_context_default_params();
    context_params.use_gpu = false;
    whisper_context* context = whisper_init_from_file_with_params(argv[1], context_params);
    if (context == nullptr) { std::cerr << "could not load Whisper model\n"; return 4; }

    whisper_state* state = whisper_init_state(context);
    if (state == nullptr) {
        std::cerr << "could not initialize Whisper state\n";
        whisper_free(context);
        return 5;
    }

    constexpr int threads = 2;
    if (whisper_pcm_to_mel_with_state(context, state, pcm.data(),
                                      static_cast<int>(pcm.size()), threads) != 0) {
        std::cerr << "Whisper mel preprocessing failed\n";
        whisper_free_state(state);
        whisper_free(context);
        return 6;
    }

    std::vector<float> probabilities(static_cast<size_t>(whisper_lang_max_id() + 1));
    const int language_id = whisper_lang_auto_detect_with_state(
        context, state, 0, threads, probabilities.data());
    if (language_id < 0 || static_cast<size_t>(language_id) >= probabilities.size()) {
        std::cerr << "Whisper language detection failed\n";
        whisper_free_state(state);
        whisper_free(context);
        return 7;
    }

    const char* language = whisper_lang_str(language_id);
    const float probability = probabilities[language_id];
    if (language == nullptr || probability < 0.0f || probability > 1.0f) {
        std::cerr << "Whisper returned an invalid language score\n";
        whisper_free_state(state);
        whisper_free(context);
        return 8;
    }

    whisper_full_params transcription = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    transcription.print_realtime = false;
    transcription.print_progress = false;
    transcription.print_timestamps = false;
    transcription.print_special = false;
    transcription.no_context = true;
    transcription.suppress_nst = true;
    transcription.language = language;
    transcription.n_threads = threads;
    if (whisper_full_with_state(context, state, transcription, pcm.data(),
                                static_cast<int>(pcm.size())) != 0) {
        std::cerr << "Whisper transcription failed\n";
        whisper_free_state(state);
        whisper_free(context);
        return 9;
    }

    std::string transcript;
    const int segments = whisper_full_n_segments_from_state(state);
    for (int i = 0; i < segments; ++i) {
        const char* text = whisper_full_get_segment_text_from_state(state, i);
        if (text != nullptr) transcript += text;
    }
    const std::string escaped = escape_json(transcript.c_str());
    if (escaped.empty()) {
        std::cerr << "Whisper returned no usable transcript\n";
        whisper_free_state(state);
        whisper_free(context);
        return 10;
    }

    std::cout << "{\"language\":\"" << language << "\",\"probability\":"
              << std::fixed << std::setprecision(6) << probability
              << ",\"transcript\":\"" << escaped << "\"}\n";

    whisper_free_state(state);
    whisper_free(context);
    return 0;
}
