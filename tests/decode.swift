import Foundation
import AVFoundation
import CoreVideo
import Darwin

// Confirm that the Mac decoder emits frames. This does not exercise Samsung AVPlay.
guard CommandLine.arguments.count == 2, let url = URL(string: CommandLine.arguments[1]) else { exit(2) }
let item = AVPlayerItem(url: url)
let output = AVPlayerItemVideoOutput(pixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
item.add(output)
let player = AVPlayer(playerItem: item)
player.isMuted = true
player.play()
let deadline = Date().addingTimeInterval(35)
while Date() < deadline {
    RunLoop.current.run(until: Date().addingTimeInterval(0.15))
    let position = item.currentTime()
    if position.seconds > 0, let buffer = output.copyPixelBuffer(forItemTime: position, itemTimeForDisplay: nil) {
        print("Decoded frame", CVPixelBufferGetWidth(buffer), "x", CVPixelBufferGetHeight(buffer))
        player.pause()
        exit(0)
    }
    if item.status == .failed { print("Decoder failed", (item.error as NSError?)?.code ?? 0); exit(1) }
}
print("Timed out waiting for decoded frame")
exit(1)
