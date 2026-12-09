package cc.webrom.wrgram;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.Set;
import java.util.UUID;

/**
 * A picker owns a draft; after submission TDLib owns its file, not the dialog.
 * SendMessage returns a pending message BEFORE the upload has finished. Neither
 * that response, a UI timeout nor closing the screen permits deleting the input.
 */
class OutgoingAttachment {
    private static final Set<String> CACHE_TYPES=Set.of("photos","documents","animations","videos","music","voice","video_notes");
    File path;
    private boolean prepared,submitted;

    static String safeName(String value,String fallback){
        String name=value==null?fallback:value.replaceAll("[^\\p{L}\\p{N}._ -]","_");
        if(name.length()>90)name=name.substring(name.length()-90);
        return name.isBlank()||name.startsWith(".")?fallback:name;
    }

    /**
     * Move within private storage (no second 2/4 GB copy). Use TDLib's per-type
     * cache so its file database/OptimizeStorage can manage the submitted source.
     * Secret-chat inputs belong to the secure cache under databaseDirectory.
     */
    final String prepare(File noBackup,String slot,String type,boolean secret){
        if(!CACHE_TYPES.contains(type))throw new IllegalArgumentException("Tipo de adjunto no válido.");
        if(path==null||!path.isFile()||!path.canRead()||path.length()==0)
            throw new IllegalArgumentException("El archivo adjunto ya no está disponible. Vuelve a seleccionarlo.");
        if(prepared)return path.getAbsolutePath();
        File account=new File(noBackup,AccountSlot.directory(slot));
        File cache=secret?new File(account,"secret"):new File(account,"files/"+type);
        File folder=new File(cache,"outgoing-"+UUID.randomUUID());
        try{
            if(!folder.mkdirs())throw new IOException("Cannot create upload directory");
            File output=new File(folder,path.getName());
            File oldParent=path.getParentFile();
            Files.move(path.toPath(),output.toPath());
            path=output;prepared=true;
            // Only an empty picker folder; album siblings must remain untouched.
            if(oldParent!=null)oldParent.delete();
            return path.getAbsolutePath();
        }catch(IOException error){
            folder.delete();
            throw new IllegalArgumentException("No se pudo preparar el archivo para enviarlo. Vuelve a seleccionarlo.",error);
        }
    }

    final void submitted(){submitted=true;}

    /** Safe for repeated/late dialog cleanup, navigation and Activity destruction. */
    final void discard(){
        if(submitted||path==null)return;
        try{
            Files.deleteIfExists(path.toPath());
            File folder=path.getParentFile();
            if(folder!=null)folder.delete();
        }catch(IOException ignored){}
    }
}
