import Foundation
import Vision
import ImageIO
import CoreVideo
let input=URL(fileURLWithPath:CommandLine.arguments[1]),prefix=CommandLine.arguments[2]
let src=CGImageSourceCreateWithURL(input as CFURL,nil)!,img=CGImageSourceCreateImageAtIndex(src,0,nil)!
let req=VNGeneratePersonSegmentationRequest();req.qualityLevel = .accurate;req.outputPixelFormat = kCVPixelFormatType_OneComponent8
let start=Date();try VNImageRequestHandler(cgImage:img,orientation:.up).perform([req]);let t=Date().timeIntervalSince(start)
guard let p=req.results?.first?.pixelBuffer else {fatalError("No person mask")}
let w=CVPixelBufferGetWidth(p),h=CVPixelBufferGetHeight(p);CVPixelBufferLockBaseAddress(p,.readOnly);defer{CVPixelBufferUnlockBaseAddress(p,.readOnly)}
let b=CVPixelBufferGetBaseAddress(p)!,stride=CVPixelBufferGetBytesPerRow(p)
var raw=Data();for y in 0..<h{raw.append(b.advanced(by:y*stride).assumingMemoryBound(to:UInt8.self),count:w)}
try raw.write(to:URL(fileURLWithPath:prefix+".u8"))
let info:[String:Any]=["width":w,"height":h,"sourceWidth":img.width,"sourceHeight":img.height,"seconds":t]
let data=try JSONSerialization.data(withJSONObject:info,options:[.prettyPrinted,.sortedKeys]);try data.write(to:URL(fileURLWithPath:prefix+".json"));FileHandle.standardOutput.write(data)
