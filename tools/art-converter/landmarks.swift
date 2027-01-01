import Foundation
import Vision
import ImageIO
let p=URL(fileURLWithPath:CommandLine.arguments[1])
let src=CGImageSourceCreateWithURL(p as CFURL,nil)!
let img=CGImageSourceCreateImageAtIndex(src,0,nil)!
let req=VNDetectFaceLandmarksRequest()
try VNImageRequestHandler(cgImage:img,orientation:.up).perform([req])
guard let f=req.results?.first,let lm=f.landmarks else {fatalError("No face landmarks")}
func points(_ r:VNFaceLandmarkRegion2D?) -> [[Double]] {
    guard let r=r else{return []}
    return r.normalizedPoints.map {pt in
        let x=f.boundingBox.minX+Double(pt.x)*f.boundingBox.width
        let y=1-(f.boundingBox.minY+Double(pt.y)*f.boundingBox.height)
        return [x*Double(img.width),y*Double(img.height)]
    }
}
let out:[String:Any]=["imageWidth":img.width,"imageHeight":img.height,"faceCount":req.results?.count ?? 0,"faceContour":points(lm.faceContour),"leftEye":points(lm.leftEye),"rightEye":points(lm.rightEye),"leftEyebrow":points(lm.leftEyebrow),"rightEyebrow":points(lm.rightEyebrow),"nose":points(lm.nose),"noseCrest":points(lm.noseCrest),"outerLips":points(lm.outerLips),"innerLips":points(lm.innerLips),"medianLine":points(lm.medianLine),"leftPupil":points(lm.leftPupil),"rightPupil":points(lm.rightPupil)]
let data=try JSONSerialization.data(withJSONObject:out,options:[.prettyPrinted,.sortedKeys])
FileHandle.standardOutput.write(data)
