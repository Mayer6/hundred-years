import Foundation
import CoreML
import Vision
import ImageIO
import CoreVideo

guard CommandLine.arguments.count >= 4 else{fatalError("usage: coreml-depth.swift model.mlpackage input.png output-prefix")}
let path=URL(fileURLWithPath:CommandLine.arguments[1]),input=URL(fileURLWithPath:CommandLine.arguments[2]),prefix=CommandLine.arguments[3]
let compileStart=Date()
let compiled=try MLModel.compileModel(at:path)
let conf=MLModelConfiguration();conf.computeUnits = .cpuAndNeuralEngine
let m=try MLModel(contentsOf:compiled,configuration:conf)
let initS=Date().timeIntervalSince(compileStart)
let vn=try VNCoreMLModel(for:m)
let req=VNCoreMLRequest(model:vn);req.imageCropAndScaleOption = .scaleFill
let src=CGImageSourceCreateWithURL(input as CFURL,nil)!
let img=CGImageSourceCreateImageAtIndex(src,0,nil)!
let start=Date();try VNImageRequestHandler(cgImage:img,orientation:.up).perform([req]);let dur=Date().timeIntervalSince(start)
var values=[Float]();var width=0, height=0
if let obs=req.results?.first as? VNPixelBufferObservation {
 let p=obs.pixelBuffer; width=CVPixelBufferGetWidth(p);height=CVPixelBufferGetHeight(p)
 CVPixelBufferLockBaseAddress(p,.readOnly);defer{CVPixelBufferUnlockBaseAddress(p,.readOnly)}
 let ptr=CVPixelBufferGetBaseAddress(p)!,stride=CVPixelBufferGetBytesPerRow(p),format=CVPixelBufferGetPixelFormatType(p)
 for y in 0..<height{let row=ptr.advanced(by:y*stride)
  if format==kCVPixelFormatType_OneComponent16Half {let a=row.assumingMemoryBound(to:UInt16.self);for x in 0..<width{values.append(Float(Float16(bitPattern:a[x])))}}
  else if format==kCVPixelFormatType_OneComponent32Float {let a=row.assumingMemoryBound(to:Float.self);for x in 0..<width{values.append(a[x])}}
  else if format==kCVPixelFormatType_OneComponent8 {let a=row.assumingMemoryBound(to:UInt8.self);for x in 0..<width{values.append(Float(a[x]))}}
  else {fatalError("unsupported depth pixel format: \(format)")}
 }
} else if let obs=req.results?.first as? VNCoreMLFeatureValueObservation,let a=obs.featureValue.multiArrayValue {
 let shape=a.shape.map{$0.intValue};guard shape.count>=2 else {fatalError("invalid depth shape")}
 width=shape.last!;height=shape[shape.count-2];guard a.count==width*height else {fatalError("unexpected channels")}
 for y in 0..<height{for x in 0..<width{values.append(a[y*width+x].floatValue)}}
} else {fatalError("No valid depth output")}
guard values.count==width*height && values.allSatisfy({$0.isFinite}) else {fatalError("invalid depth values")}
let data=values.withUnsafeBufferPointer{Data(buffer:$0)};try data.write(to:URL(fileURLWithPath:prefix+".f32"))
let meta:[String:Any]=["method":"Depth Anything V2 Small CoreML","license":"Apache-2.0","computeUnits":"cpuAndNeuralEngine","initializationSeconds":initS,"inferenceSeconds":dur,"inputWidth":img.width,"inputHeight":img.height,"outputWidth":width,"outputHeight":height,"min":values.min()!,"max":values.max()!,"relativeDepthOnly":true,"notMetric":true,"hiddenGeometryKnown":false,"modelInput":m.modelDescription.inputDescriptionsByName.mapValues{$0.debugDescription},"modelOutput":m.modelDescription.outputDescriptionsByName.mapValues{$0.debugDescription}]
let j=try JSONSerialization.data(withJSONObject:meta,options:[.prettyPrinted,.sortedKeys]);try j.write(to:URL(fileURLWithPath:prefix+".json"));FileHandle.standardOutput.write(j)
